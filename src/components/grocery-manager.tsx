"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type PantryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  expiryDate: string;
};

type GroceryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  bought: boolean;
};

type GroceryData = {
  pantry: PantryItem[];
  groceries: GroceryItem[];
};

type Section = "overview" | "pantry" | "groceries";
type ModalState =
  | { kind: "pantry"; item?: PantryItem }
  | { kind: "grocery"; item?: GroceryItem }
  | null;

const STORAGE_KEY = "goodthings-grocery-data-v1";
const CATEGORIES = ["Produce", "Dairy", "Bakery", "Pantry", "Meat & seafood", "Frozen", "Household", "Other"];
const UNITS = ["items", "kg", "g", "L", "ml", "packs", "pieces"];
const LOW_STOCK_THRESHOLD = 2;

function dateOffset(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function makeDemoData(): GroceryData {
  return {
    pantry: [
      { id: "p1", name: "Avocados", quantity: 3, unit: "pieces", category: "Produce", expiryDate: dateOffset(2) },
      { id: "p2", name: "Oat milk", quantity: 1, unit: "L", category: "Dairy", expiryDate: dateOffset(5) },
      { id: "p3", name: "Sourdough bread", quantity: 1, unit: "items", category: "Bakery", expiryDate: dateOffset(1) },
      { id: "p4", name: "Cherry tomatoes", quantity: 0.5, unit: "kg", category: "Produce", expiryDate: dateOffset(4) },
      { id: "p5", name: "Rolled oats", quantity: 1.2, unit: "kg", category: "Pantry", expiryDate: "" },
      { id: "p6", name: "Free-range eggs", quantity: 6, unit: "items", category: "Dairy", expiryDate: dateOffset(12) },
      { id: "p7", name: "Pasta", quantity: 1, unit: "packs", category: "Pantry", expiryDate: "" },
      { id: "p8", name: "Baby spinach", quantity: 1, unit: "packs", category: "Produce", expiryDate: dateOffset(-1) },
    ],
    groceries: [
      { id: "g1", name: "Olive oil", quantity: 1, unit: "items", category: "Pantry", bought: false },
      { id: "g2", name: "Bananas", quantity: 6, unit: "pieces", category: "Produce", bought: false },
      { id: "g3", name: "Dish soap", quantity: 1, unit: "items", category: "Household", bought: true },
    ],
  };
}

function localDateString() {
  return dateOffset(0);
}

function expiryState(date: string, today: string): "expired" | "soon" | "ok" | "none" {
  if (!date) return "none";
  const todayDate = new Date(`${today}T12:00:00`);
  const expiry = new Date(`${date}T12:00:00`);
  const days = Math.round((expiry.getTime() - todayDate.getTime()) / 86_400_000);
  if (days < 0) return "expired";
  if (days <= 7) return "soon";
  return "ok";
}

function formatExpiry(date: string, today: string) {
  if (!date) return "No expiry date";
  const state = expiryState(date, today);
  if (state === "expired") return "Expired";
  if (state === "soon") {
    const days = Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000);
    return days === 0 ? "Expires today" : `Expiring soon · ${days}d`;
  }
  return `OK · Best before ${new Date(`${date}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" })}`;
}

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isGroceryData(value: unknown): value is GroceryData {
  if (!value || typeof value !== "object") return false;
  const data = value as Partial<GroceryData>;
  return Array.isArray(data.pantry) && Array.isArray(data.groceries);
}

function formatQuantity(quantity: number) {
  return Number.isInteger(quantity) ? String(quantity) : String(Number(quantity.toFixed(2)));
}

function formatUnit(quantity: number, unit: string) {
  if (unit === "items") return quantity === 1 ? "item" : "items";
  if (unit === "pieces") return quantity === 1 ? "piece" : "pieces";
  return unit;
}

function formatStock(quantity: number, unit: string) {
  return `${formatQuantity(quantity)} ${formatUnit(quantity, unit)}`;
}

function categoryEmoji(category: string, itemName: string) {
  const normalizedName = itemName.toLowerCase();
  if (category === "Produce") {
    if (normalizedName.includes("banana")) return "🍌";
    if (normalizedName.includes("avocado")) return "🥑";
    if (normalizedName.includes("tomato")) return "🍅";
    if (normalizedName.includes("spinach")) return "🥬";
    return "🥬";
  }
  const icons: Record<string, string> = {
    Dairy: "🥛",
    Bakery: "🍞",
    Pantry: "🥫",
    "Meat & seafood": "🐟",
    Frozen: "🧊",
    Household: "🧽",
    Other: "🛍️",
  };
  return icons[category] ?? "🛍️";
}

export default function GroceryManager() {
  const [data, setData] = useState<GroceryData>({ pantry: [], groceries: [] });
  const [activeSection, setActiveSection] = useState<Section>("overview");
  const [modal, setModal] = useState<ModalState>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [toast, setToast] = useState("");
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [today, setToday] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed: unknown = JSON.parse(saved);
          if (!isGroceryData(parsed)) throw new Error("Saved grocery data has an unexpected format.");
          setData(parsed);
        } else {
          setData(makeDemoData());
        }
      } catch {
        setData(makeDemoData());
        setStorageError("We couldn’t read your saved list. Your demo data is still available in this tab.");
      } finally {
        const currentDate = localDateString();
        setToday(currentDate);
        setReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      window.setTimeout(() => setStorageError("Changes are visible now, but couldn’t be saved on this device."), 0);
    }
  }, [data, ready]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const lowStock = useMemo(
    () => data.pantry.filter((item) => item.quantity <= LOW_STOCK_THRESHOLD),
    [data.pantry],
  );
  const expiring = useMemo(
    () => data.pantry.filter((item) => expiryState(item.expiryDate, today) === "soon" || expiryState(item.expiryDate, today) === "expired"),
    [data.pantry, today],
  );
  const pendingGroceries = data.groceries.filter((item) => !item.bought);
  const boughtGroceries = data.groceries.filter((item) => item.bought);
  const filteredPantry = data.pantry.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(search.trim().toLowerCase());
    const matchesCategory = categoryFilter === "All categories" || item.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  function showToast(message: string) {
    setToast(message);
  }

  function savePantry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const quantity = Number(form.get("quantity"));
    const unit = String(form.get("unit") ?? "items");
    const category = String(form.get("category") ?? "Other");
    const expiryDate = String(form.get("expiryDate") ?? "");
    if (!name || !Number.isFinite(quantity) || quantity < 0) return;
    if (modal?.kind === "pantry" && modal.item) {
      setData((current) => ({
        ...current,
        pantry: current.pantry.map((item) => item.id === modal.item?.id
          ? { ...item, name, quantity, unit, category, expiryDate }
          : item),
      }));
      showToast(`${name} updated`);
    } else {
      setData((current) => ({
        ...current,
        pantry: [{ id: createId(), name, quantity, unit, category, expiryDate }, ...current.pantry],
      }));
      showToast(`${name} added to your pantry`);
    }
    setModal(null);
  }

  function saveGrocery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const quantity = Number(form.get("quantity"));
    const unit = String(form.get("unit") ?? "items");
    const category = String(form.get("category") ?? "Other");
    if (!name || !Number.isFinite(quantity) || quantity <= 0) return;
    if (modal?.kind === "grocery" && modal.item) {
      setData((current) => ({
        ...current,
        groceries: current.groceries.map((item) => item.id === modal.item?.id
          ? { ...item, name, quantity, unit, category }
          : item),
      }));
      showToast(`${name} updated`);
    } else {
      setData((current) => ({
        ...current,
        groceries: [{ id: createId(), name, quantity, unit, category, bought: false }, ...current.groceries],
      }));
      showToast(`${name} added to your grocery list`);
    }
    setModal(null);
  }

  function addSuggestion(item: PantryItem) {
    const existing = data.groceries.find((grocery) => !grocery.bought && grocery.name.toLowerCase() === item.name.toLowerCase());
    if (existing) {
      showToast(`${item.name} is already on your list`);
      return;
    }
    const quantity = Math.max(1, Math.ceil(3 - item.quantity));
    setData((current) => ({
      ...current,
      groceries: [{ id: createId(), name: item.name, quantity, unit: item.unit, category: item.category, bought: false }, ...current.groceries],
    }));
    showToast(`${item.name} added to your grocery list`);
  }

  function deletePantry(item: PantryItem) {
    if (!window.confirm(`Remove ${item.name} from your pantry?`)) return;
    setData((current) => ({ ...current, pantry: current.pantry.filter((entry) => entry.id !== item.id) }));
    showToast(`${item.name} removed from your pantry`);
  }

  function deleteGrocery(item: GroceryItem) {
    setData((current) => ({ ...current, groceries: current.groceries.filter((entry) => entry.id !== item.id) }));
    showToast(`${item.name} removed from your list`);
  }

  function restoreDemo() {
    if (!window.confirm("Restore the sample pantry and grocery list? This replaces your current data.")) return;
    setData(makeDemoData());
    setSearch("");
    setCategoryFilter("All categories");
    showToast("Demo data restored");
  }

  function toggleBought(item: GroceryItem) {
    setData((current) => ({
      ...current,
      groceries: current.groceries.map((entry) => entry.id === item.id ? { ...entry, bought: !entry.bought } : entry),
    }));
  }

  const pageTitle = activeSection === "overview" ? "Your kitchen, in good shape." : activeSection === "pantry" ? "Pantry" : "Grocery list";

  return (
    <div className="gro-app">
      <aside className="gro-sidebar">
        <Link className="gro-brand" href="/" aria-label="Goodthings home">
          <span className="gro-brand-icon">g<span>.</span></span>
          <span className="gro-brand-name">goodthings<span>your kitchen, considered</span></span>
        </Link>

        <div className="gro-side-label">YOUR SPACE</div>
        <nav className="gro-nav" aria-label="Main navigation">
          <button className={activeSection === "overview" ? "active" : ""} onClick={() => setActiveSection("overview")}>
            <span className="gro-nav-icon">◫</span> Overview
          </button>
          <button className={activeSection === "pantry" ? "active" : ""} onClick={() => setActiveSection("pantry")}>
            <span className="gro-nav-icon">▤</span> My pantry
            <span className="gro-nav-count">{data.pantry.length}</span>
          </button>
          <button className={activeSection === "groceries" ? "active" : ""} onClick={() => setActiveSection("groceries")}>
            <span className="gro-nav-icon">☷</span> Grocery list
            {pendingGroceries.length > 0 && <span className="gro-nav-count">{pendingGroceries.length}</span>}
          </button>
        </nav>

        <div className="gro-sidebar-note">
          <span className="gro-note-mark">✳</span>
          <p>Good food starts with knowing what you have.</p>
          <span>Small steps, less waste.</span>
        </div>
        <div className="gro-profile">
          <div className="gro-avatar">M</div>
          <div><strong>My kitchen</strong><span>Personal space</span></div>
          <span className="gro-profile-dots">···</span>
        </div>
      </aside>

      <main className="gro-main">
        <header className="gro-topbar">
          <div className="gro-breadcrumb"><span>MY KITCHEN</span><span className="gro-crumb-slash">/</span>{activeSection === "overview" ? "OVERVIEW" : activeSection === "pantry" ? "PANTRY" : "GROCERY LIST"}</div>
          <div className="gro-top-actions">
            <label className="gro-search">
              <span aria-hidden="true">⌕</span>
              <input aria-label="Search pantry" placeholder="Search pantry..." value={search} onChange={(event) => setSearch(event.target.value)} />
              <kbd>⌘ K</kbd>
            </label>
            <button className="gro-icon-button" aria-label="Restore demo data" title="Restore demo data" onClick={restoreDemo}>↺</button>
            <button className="gro-add-button" onClick={() => setModal({ kind: activeSection === "groceries" ? "grocery" : "pantry" })}>
              <span>＋</span> {activeSection === "groceries" ? "Add to list" : "Add an item"}
            </button>
          </div>
        </header>

        <div className="gro-content">
          {storageError && <div className="gro-storage-alert" role="status">{storageError}</div>}
          <section className="gro-page-heading">
            <div>
              <div className="gro-eyebrow">{activeSection === "overview" ? today ? new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date(`${today}T12:00:00`)).toUpperCase() : "YOUR KITCHEN TODAY" : "A LITTLE MORE ORGANIZED"}</div>
              <h1>{pageTitle}</h1>
              <p>{activeSection === "overview" ? "A fresh look at what’s in your kitchen and what’s next." : activeSection === "pantry" ? "Everything you have, all in one place." : "A thoughtful list for your next trip to the market."}</p>
            </div>
            <button className="gro-demo-button" onClick={restoreDemo}><span>↻</span> Reset demo</button>
          </section>

          {activeSection === "overview" && (
            <Overview
              pantry={data.pantry}
              today={today}
              lowStock={lowStock}
              expiring={expiring}
              groceries={pendingGroceries}
              onAddSuggestion={addSuggestion}
              onShowPantry={() => setActiveSection("pantry")}
              onShowGroceries={() => setActiveSection("groceries")}
              onToggleBought={toggleBought}
              onEditPantry={(item) => setModal({ kind: "pantry", item })}
            />
          )}

          {activeSection === "pantry" && (
            <PantryView
              items={filteredPantry}
              allCount={data.pantry.length}
              today={today}
              search={search}
              categoryFilter={categoryFilter}
              onCategoryChange={setCategoryFilter}
              onAdd={() => setModal({ kind: "pantry" })}
              onEdit={(item) => setModal({ kind: "pantry", item })}
              onDelete={deletePantry}
            />
          )}

          {activeSection === "groceries" && (
            <GroceryView
              pending={pendingGroceries}
              bought={boughtGroceries}
              onAdd={() => setModal({ kind: "grocery" })}
              onEdit={(item) => setModal({ kind: "grocery", item })}
              onDelete={deleteGrocery}
              onToggle={toggleBought}
            />
          )}

          <footer className="gro-footer"><span>GOODTHINGS</span><span>Less waste, more wonderful.</span><span>Made for your everyday.</span></footer>
        </div>
      </main>

      {modal && (
        <ItemDialog
          key={`${modal.kind}-${modal.item?.id ?? "new"}`}
          modal={modal}
          onClose={() => setModal(null)}
          onPantrySubmit={savePantry}
          onGrocerySubmit={saveGrocery}
        />
      )}
      {toast && <div className="gro-toast" role="status">{toast}</div>}
      {!ready && <div className="gro-loading" role="status">Getting your kitchen ready…</div>}
    </div>
  );
}

function Overview({
  pantry,
  today,
  lowStock,
  expiring,
  groceries,
  onAddSuggestion,
  onShowPantry,
  onShowGroceries,
  onToggleBought,
  onEditPantry,
}: {
  pantry: PantryItem[];
  today: string;
  lowStock: PantryItem[];
  expiring: PantryItem[];
  groceries: GroceryItem[];
  onAddSuggestion: (item: PantryItem) => void;
  onShowPantry: () => void;
  onShowGroceries: () => void;
  onToggleBought: (item: GroceryItem) => void;
  onEditPantry: (item: PantryItem) => void;
}) {
  return (
    <>
      <div className="gro-stats-grid">
        <article className="gro-stat-card gro-stat-green">
          <div className="gro-stat-top"><span>IN YOUR PANTRY</span><span className="gro-stat-icon">▤</span></div>
          <div className="gro-stat-number">{pantry.length}<span> items</span></div>
          <button onClick={onShowPantry}>Take a look <span>↗</span></button>
        </article>
        <article className="gro-stat-card">
          <div className="gro-stat-top"><span>ON YOUR LIST</span><span className="gro-stat-icon gro-icon-peach">☷</span></div>
          <div className="gro-stat-number">{groceries.length}<span> to pick up</span></div>
          <button onClick={onShowGroceries}>Open your list <span>↗</span></button>
        </article>
        <article className="gro-stat-card">
          <div className="gro-stat-top"><span>WORTH A LOOK</span><span className="gro-stat-icon gro-icon-yellow">✳</span></div>
          <div className="gro-stat-number">{lowStock.length + expiring.filter((item) => !lowStock.some((low) => low.id === item.id)).length}<span> little reminders</span></div>
          <button onClick={onShowPantry}>See suggestions <span>↗</span></button>
        </article>
      </div>

      <div className="gro-overview-grid">
        <section className="gro-panel gro-suggestions">
          <div className="gro-panel-heading">
            <div><div className="gro-panel-eyebrow">A GENTLE NUDGE</div><h2>Worth adding to your list</h2></div>
            <span className="gro-heading-spark">✳</span>
          </div>
          {lowStock.length + expiring.length === 0 ? (
            <div className="gro-empty-inline"><span>✦</span><div><strong>All stocked up, looking good.</strong><p>We’ll let you know when something needs a little attention.</p></div></div>
          ) : (
            <div className="gro-suggestion-list">
              {Array.from(new Map([...lowStock, ...expiring].map((item) => [item.id, item])).values()).slice(0, 5).map((item) => {
                const isLow = item.quantity <= LOW_STOCK_THRESHOLD;
                const status = expiryState(item.expiryDate, today);
                return (
                  <div className="gro-suggestion-row" key={item.id}>
                    <span className="gro-food-icon">{categoryEmoji(item.category, item.name)}</span>
                    <div className="gro-suggestion-copy">
                      <strong>{item.name}</strong>
                      <span>{isLow ? `Running low · ${formatStock(item.quantity, item.unit)} left` : formatExpiry(item.expiryDate, today)}</span>
                    </div>
                    <span className={`gro-status-tag ${status === "expired" ? "is-expired" : status === "soon" ? "is-soon" : "is-low"}`}>
                      {status === "expired" ? "Expired" : status === "soon" ? "Use soon" : "Low stock"}
                    </span>
                    <button className="gro-small-add" aria-label={`Add ${item.name} to grocery list`} onClick={() => onAddSuggestion(item)}>＋</button>
                  </div>
                );
              })}
            </div>
          )}
          <button className="gro-text-link" onClick={onShowPantry}>See all pantry items <span>→</span></button>
        </section>

        <section className="gro-panel gro-list-preview">
          <div className="gro-panel-heading">
            <div><div className="gro-panel-eyebrow">YOUR NEXT MARKET RUN</div><h2>On the grocery list</h2></div>
            <button className="gro-view-all" onClick={onShowGroceries}>View all <span>↗</span></button>
          </div>
          {groceries.length === 0 ? (
            <div className="gro-empty-inline"><span>☷</span><div><strong>Your list is taking a breather.</strong><p>Add something you need for your next shop.</p></div></div>
          ) : (
            <div className="gro-check-list">
              {groceries.slice(0, 5).map((item) => (
                <label className="gro-check-row" key={item.id}>
                  <input type="checkbox" checked={item.bought} onChange={() => onToggleBought(item)} />
                  <span className="gro-check-custom" aria-hidden="true"></span>
                  <span className={`gro-check-name ${item.bought ? "is-done" : ""}`}>{item.name}</span>
                  <span className="gro-check-qty">{formatStock(item.quantity, item.unit)}</span>
                </label>
              ))}
            </div>
          )}
          <button className="gro-add-list-link" onClick={onShowGroceries}><span>＋</span> Add to your list</button>
        </section>
      </div>

      <section className="gro-panel gro-pantry-preview">
        <div className="gro-panel-heading">
          <div><div className="gro-panel-eyebrow">A QUICK PEEK</div><h2>Recently in your pantry</h2></div>
          <button className="gro-view-all" onClick={onShowPantry}>See pantry <span>↗</span></button>
        </div>
        {pantry.length === 0 ? (
          <div className="gro-empty-inline"><span>▤</span><div><strong>Your pantry is ready for its first item.</strong><p>Add a few things and we’ll help keep an eye on them.</p></div></div>
        ) : (
          <div className="gro-pantry-cards">
            {pantry.slice(0, 4).map((item) => {
              const status = expiryState(item.expiryDate, today);
              return (
                <button className="gro-pantry-mini" key={item.id} onClick={() => onEditPantry(item)}>
                  <span className="gro-mini-emoji">{categoryEmoji(item.category, item.name)}</span>
                  <span className="gro-mini-name">{item.name}</span>
                  <span className="gro-mini-qty">{formatStock(item.quantity, item.unit)}</span>
                  <span className={`gro-mini-expiry ${status === "expired" ? "is-expired" : status === "soon" ? "is-soon" : ""}`}>{formatExpiry(item.expiryDate, today)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

function PantryView({
  items,
  allCount,
  today,
  search,
  categoryFilter,
  onCategoryChange,
  onAdd,
  onEdit,
  onDelete,
}: {
  items: PantryItem[];
  allCount: number;
  today: string;
  search: string;
  categoryFilter: string;
  onCategoryChange: (value: string) => void;
  onAdd: () => void;
  onEdit: (item: PantryItem) => void;
  onDelete: (item: PantryItem) => void;
}) {
  return (
    <section className="gro-panel gro-table-panel">
      <div className="gro-list-toolbar">
        <div><strong>{items.length}</strong><span> of {allCount} pantry items</span></div>
        <div className="gro-filter-wrap">
          <label className="gro-filter-label" htmlFor="category-filter">Category</label>
          <select id="category-filter" value={categoryFilter} onChange={(event) => onCategoryChange(event.target.value)}>
            <option>All categories</option>
            {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
          </select>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="gro-empty-state">
          <span className="gro-empty-illustration">{search ? "⌕" : "🥬"}</span>
          <h3>{search || categoryFilter !== "All categories" ? "No items found" : "A little room for something good."}</h3>
          <p>{search || categoryFilter !== "All categories" ? "Try another search or category." : "Add your first pantry item and keep your kitchen in view."}</p>
          {allCount === 0 && <button className="gro-add-button" onClick={onAdd}>＋ Add a pantry item</button>}
        </div>
      ) : (
        <div className="gro-table-scroll">
          <table className="gro-table">
            <thead><tr><th>ITEM</th><th>CATEGORY</th><th>QUANTITY LEFT</th><th>FRESHNESS</th><th><span className="gro-sr-only">Actions</span></th></tr></thead>
            <tbody>
              {items.map((item) => {
                const status = expiryState(item.expiryDate, today);
                return (
                  <tr key={item.id}>
                    <td><div className="gro-table-item"><span className="gro-food-icon">{categoryEmoji(item.category, item.name)}</span><strong>{item.name}</strong></div></td>
                    <td><span className="gro-category-label">{item.category}</span></td>
                    <td><strong className="gro-quantity">{formatQuantity(item.quantity)}</strong><span className="gro-unit">{formatUnit(item.quantity, item.unit)}</span>{item.quantity <= LOW_STOCK_THRESHOLD && <span className="gro-low-pill">LOW</span>}</td>
                    <td><span className={`gro-expiry-label ${status === "expired" ? "is-expired" : status === "soon" ? "is-soon" : status === "none" ? "is-none" : ""}`}><span></span>{formatExpiry(item.expiryDate, today)}</span></td>
                    <td><div className="gro-row-actions"><button aria-label={`Edit ${item.name}`} onClick={() => onEdit(item)}>Edit</button><button aria-label={`Delete ${item.name}`} onClick={() => onDelete(item)}>×</button></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {items.length > 0 && <div className="gro-table-foot"><span>✳</span> Freshness reminders appear when an item expires within 7 days.</div>}
    </section>
  );
}

function GroceryView({
  pending,
  bought,
  onAdd,
  onEdit,
  onDelete,
  onToggle,
}: {
  pending: GroceryItem[];
  bought: GroceryItem[];
  onAdd: () => void;
  onEdit: (item: GroceryItem) => void;
  onDelete: (item: GroceryItem) => void;
  onToggle: (item: GroceryItem) => void;
}) {
  return (
    <section className="gro-panel gro-grocery-panel">
      <div className="gro-grocery-summary">
        <div><span className="gro-panel-eyebrow">NEXT TIME YOU’RE OUT</span><h2>A list that knows what you need.</h2><p>{pending.length === 0 ? "Nothing to pick up right now. Enjoy the breathing room." : `${pending.length} ${pending.length === 1 ? "thing" : "things"} to pick up, at your own pace.`}</p></div>
        <div className="gro-bag-illustration" aria-hidden="true">🧺</div>
      </div>
      {pending.length === 0 && bought.length === 0 ? (
        <div className="gro-empty-state gro-grocery-empty"><span className="gro-empty-illustration">☷</span><h3>Your next shopping list starts here.</h3><p>Add an item, or let a pantry suggestion give you a nudge.</p><button className="gro-add-button" onClick={onAdd}>＋ Add to grocery list</button></div>
      ) : (
        <>
          <div className="gro-grocery-list">
            {pending.length === 0 && <div className="gro-all-done"><span>✦</span> Everything picked up. Nice work!</div>}
            {pending.map((item) => (
              <div className="gro-grocery-row" key={item.id}>
                <label className="gro-grocery-check">
                  <input type="checkbox" checked={item.bought} onChange={() => onToggle(item)} aria-label={`Mark ${item.name} as bought`} />
                  <span className="gro-check-custom" aria-hidden="true"></span>
                </label>
                <span className="gro-food-icon">{categoryEmoji(item.category, item.name)}</span>
                <div className="gro-grocery-name"><strong>{item.name}</strong><span>{item.category}</span></div>
                <span className="gro-grocery-quantity">{formatQuantity(item.quantity)} <span>{formatUnit(item.quantity, item.unit)}</span></span>
                <div className="gro-row-actions"><button aria-label={`Edit ${item.name}`} onClick={() => onEdit(item)}>Edit</button><button aria-label={`Delete ${item.name}`} onClick={() => onDelete(item)}>×</button></div>
              </div>
            ))}
          </div>
          <button className="gro-add-list-link gro-grocery-add" onClick={onAdd}><span>＋</span> Add another item</button>
          {bought.length > 0 && (
            <details className="gro-bought-details">
              <summary>Picked up <span>{bought.length}</span></summary>
              <div className="gro-grocery-list gro-bought-list">
                {bought.map((item) => (
                  <div className="gro-grocery-row is-bought" key={item.id}>
                    <label className="gro-grocery-check"><input type="checkbox" checked={item.bought} onChange={() => onToggle(item)} aria-label={`Unmark ${item.name} as bought`} /><span className="gro-check-custom" aria-hidden="true"></span></label>
                    <span className="gro-food-icon">{categoryEmoji(item.category, item.name)}</span>
                    <div className="gro-grocery-name"><strong>{item.name}</strong><span>{item.category}</span></div>
                    <span className="gro-grocery-quantity">{formatQuantity(item.quantity)} <span>{formatUnit(item.quantity, item.unit)}</span></span>
                    <div className="gro-row-actions"><button aria-label={`Edit ${item.name}`} onClick={() => onEdit(item)}>Edit</button><button aria-label={`Delete ${item.name}`} onClick={() => onDelete(item)}>×</button></div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function ItemDialog({
  modal,
  onClose,
  onPantrySubmit,
  onGrocerySubmit,
}: {
  modal: Exclude<ModalState, null>;
  onClose: () => void;
  onPantrySubmit: (event: FormEvent<HTMLFormElement>) => void;
  onGrocerySubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const item = modal.item;
  const isPantry = modal.kind === "pantry";
  const submit = isPantry ? onPantrySubmit : onGrocerySubmit;
  return (
    <div className="gro-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <section className="gro-modal" role="dialog" aria-modal="true" aria-labelledby="gro-modal-title">
        <button className="gro-modal-close" aria-label="Close dialog" onClick={onClose}>×</button>
        <span className="gro-modal-mark">{isPantry ? "▤" : "☷"}</span>
        <div className="gro-panel-eyebrow">{item ? "A LITTLE UPDATE" : isPantry ? "KEEPING TRACK" : "NEXT MARKET RUN"}</div>
        <h2 id="gro-modal-title">{item ? `Edit ${isPantry ? "pantry item" : "grocery item"}` : isPantry ? "Add to your pantry" : "Add to your list"}</h2>
        <p className="gro-modal-description">{isPantry ? "Keep a little note of what’s in your kitchen." : "Make a note of what you’d like to pick up."}</p>
        <form onSubmit={submit} className="gro-form">
          <label htmlFor="gro-item-name">Item name</label>
          <input id="gro-item-name" name="name" autoFocus required maxLength={70} placeholder="e.g. Fresh strawberries" defaultValue={item?.name ?? ""} />
          <div className="gro-form-grid">
            <div><label htmlFor="gro-item-quantity">Quantity</label><input id="gro-item-quantity" name="quantity" type="number" min={isPantry ? "0" : "0.01"} step="any" required defaultValue={item?.quantity ?? 1} /></div>
            <div><label htmlFor="gro-item-unit">Unit</label><select id="gro-item-unit" name="unit" defaultValue={item?.unit ?? "items"}>{UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></div>
          </div>
          <label htmlFor="gro-item-category">Category</label>
          <select id="gro-item-category" name="category" defaultValue={item?.category ?? "Produce"}>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select>
          {isPantry && <><label htmlFor="gro-item-expiry">Expiry date <span>OPTIONAL</span></label><input id="gro-item-expiry" name="expiryDate" type="date" defaultValue={modal.kind === "pantry" ? modal.item?.expiryDate ?? "" : ""} /></>}
          <div className="gro-form-actions"><button type="button" className="gro-cancel-button" onClick={onClose}>Cancel</button><button type="submit" className="gro-add-button">{item ? "Save changes" : isPantry ? "Add to pantry" : "Add to list"}</button></div>
        </form>
      </section>
    </div>
  );
}
