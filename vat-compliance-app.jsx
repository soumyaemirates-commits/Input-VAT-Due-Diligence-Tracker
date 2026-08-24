import React, { useState, useEffect, useMemo } from "react";
import {
  LayoutDashboard, Users, Receipt, Plus, X, ChevronRight, ChevronLeft,
  AlertTriangle, CheckCircle2, Circle, Building2, User, Landmark,
  FileText, Clock, ShieldCheck, Trash2, Loader2
} from "lucide-react";

/* ---------- Design tokens ---------- */
const C = {
  bg: "#F6F3EC",
  surface: "#FFFFFF",
  ink: "#152238",
  inkSoft: "#4C5A6E",
  line: "#E4DDCC",
  lineSoft: "#EFEAE0",
  gold: "#AD7F26",
  goldSoft: "#F1E4C4",
  success: "#3F7D58",
  successSoft: "#E3EFE6",
  warning: "#B9791E",
  warningSoft: "#F6E9D3",
  danger: "#AE4432",
  dangerSoft: "#F5E1DC",
  slateChip: "#EDEAE2",
};

const FONT_IMPORT = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
`;

const fontDisplay = { fontFamily: "'Fraunces', serif" };
const fontBody = { fontFamily: "'Inter', sans-serif" };
const fontMono = { fontFamily: "'IBM Plex Mono', monospace" };

/* ---------- Constants ---------- */
const THRESH_SINGLE = 10000;
const THRESH_CUM = 100000;
const THRESH_BANK = 375000;
const DEADLINE = new Date("2026-10-01T00:00:00");

const STORAGE_KEY = "fta13-compliance-data";

const fmtAED = (n) =>
  "AED " + Number(n || 0).toLocaleString("en-AE", { maximumFractionDigits: 0 });

const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------- Sample seed (used only if no stored data yet) ---------- */
const seedSuppliers = [
  {
    id: uid(),
    name: "Al Reem Building Materials LLC",
    type: "company",
    idDoc: "Trade License 78421",
    idExpiry: "2027-03-11",
    repName: "Khalid Al Mansoori",
    repIdDoc: "Emirates ID 784-1985-XXXXXXX-1",
    riskRating: "Low",
    verification: {
      idVerified: true,
      repVerified: true,
      meetingDone: true,
      meetingDate: "2026-08-02",
      meetingType: "Physical",
      transactionGenuine: true,
      activityMatch: true,
      bankConfirmed: true,
      responsiblePerson: "Fatima Al Suwaidi",
      notes: "Long-standing supplier, verified at site visit.",
    },
  },
  {
    id: uid(),
    name: "Zayed Freelance Consulting",
    type: "individual",
    idDoc: "Emirates ID 784-1990-XXXXXXX-4",
    idExpiry: "2028-01-20",
    repName: "",
    repIdDoc: "",
    riskRating: "Medium",
    verification: {
      idVerified: true,
      repVerified: true,
      meetingDone: false,
      meetingDate: "",
      meetingType: "",
      transactionGenuine: false,
      activityMatch: true,
      bankConfirmed: false,
      responsiblePerson: "",
      notes: "",
    },
  },
];

const seedTransactions = [
  { id: uid(), supplierId: seedSuppliers[0].id, date: "2026-08-10", amount: 145000, description: "Cement & steel supply", paymentMethod: "Bank transfer" },
  { id: uid(), supplierId: seedSuppliers[0].id, date: "2026-07-02", amount: 210000, description: "Bulk aggregate order", paymentMethod: "Bank transfer" },
  { id: uid(), supplierId: seedSuppliers[1].id, date: "2026-08-15", amount: 12500, description: "Marketing strategy consulting", paymentMethod: "Bank transfer" },
  { id: uid(), supplierId: seedSuppliers[1].id, date: "2026-06-20", amount: 9000, description: "Brand audit", paymentMethod: "Cheque" },
];

const emptyVerification = () => ({
  idVerified: false,
  repVerified: false,
  meetingDone: false,
  meetingDate: "",
  meetingType: "",
  transactionGenuine: false,
  activityMatch: false,
  bankConfirmed: false,
  responsiblePerson: "",
  notes: "",
});

/* ---------- Compliance math ---------- */
function supplierStats(supplier, transactions) {
  const tx = transactions
    .filter((t) => t.supplierId === supplier.id)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 12);
  const recent = tx.filter((t) => new Date(t.date) >= cutoff);
  const cumulative12mo = recent.reduce((s, t) => s + Number(t.amount || 0), 0);
  const maxSingle = tx.reduce((m, t) => Math.max(m, Number(t.amount || 0)), 0);

  const requiresVerification = maxSingle > THRESH_SINGLE || cumulative12mo > THRESH_CUM;
  const requiresBank = cumulative12mo > THRESH_BANK;

  const v = supplier.verification || emptyVerification();
  const idOk = supplier.type === "individual" ? v.idVerified : v.idVerified && v.repVerified;
  const checklistDone =
    idOk && v.meetingDone && v.transactionGenuine && v.activityMatch && (!requiresBank || v.bankConfirmed);

  let status = "not-required";
  if (requiresVerification) status = checklistDone ? "complete" : "incomplete";

  return { tx, cumulative12mo, maxSingle, requiresVerification, requiresBank, status };
}

/* ---------- Small UI atoms ---------- */
function StatusChip({ status }) {
  const map = {
    complete: { label: "Complete", bg: C.successSoft, fg: C.success, Icon: CheckCircle2 },
    incomplete: { label: "Incomplete", bg: C.dangerSoft, fg: C.danger, Icon: AlertTriangle },
    "not-required": { label: "Not required", bg: C.slateChip, fg: C.inkSoft, Icon: Circle },
  };
  const s = map[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
      style={{ background: s.bg, color: s.fg, ...fontBody }}
    >
      <s.Icon size={12} strokeWidth={2.5} />
      {s.label}
    </span>
  );
}

function ThresholdLadder({ cumulative12mo, maxSingle, requiresBank }) {
  // Signature element: a stepped ledger gauge marking the three FTA thresholds.
  const marks = [
    { label: "AED 10,000", sub: "single supply", value: THRESH_SINGLE },
    { label: "AED 100,000", sub: "12-mo cumulative", value: THRESH_CUM },
    { label: "AED 375,000", sub: "bank confirmation", value: THRESH_BANK },
  ];
  const top = THRESH_BANK * 1.15;
  const pos = Math.min(cumulative12mo / top, 1);

  return (
    <div className="flex gap-4 items-stretch" style={fontBody}>
      <div className="relative w-3 rounded-full" style={{ background: C.lineSoft }}>
        <div
          className="absolute bottom-0 left-0 right-0 rounded-full"
          style={{
            height: `${pos * 100}%`,
            background: `linear-gradient(180deg, ${C.gold}, ${C.ink})`,
            transition: "height 0.4s ease",
          }}
        />
        {marks.map((m, i) => (
          <div
            key={m.value}
            className="absolute left-1/2 w-4 h-[2px]"
            style={{
              bottom: `${(m.value / top) * 100}%`,
              transform: "translateX(-50%)",
              background: C.surface,
            }}
          />
        ))}
      </div>
      <div className="flex flex-col justify-between py-0.5">
        {[...marks].reverse().map((m) => (
          <div key={m.value}>
            <div className="text-xs font-semibold" style={{ color: C.ink, ...fontMono }}>
              {m.label}
            </div>
            <div className="text-[11px]" style={{ color: C.inkSoft }}>
              {m.sub}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: C.inkSoft, ...fontBody }}>
        {label}
      </span>
      {children}
    </label>
  );
}

const inputStyle = {
  border: `1px solid ${C.line}`,
  borderRadius: 8,
  padding: "8px 10px",
  fontSize: 14,
  color: C.ink,
  background: C.surface,
  outline: "none",
  ...fontBody,
};

function Checkline({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className="w-full flex items-center gap-2.5 text-left px-3 py-2.5 rounded-lg transition-colors"
      style={{
        background: checked ? C.successSoft : C.lineSoft,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      {checked ? (
        <CheckCircle2 size={17} style={{ color: C.success, flexShrink: 0 }} />
      ) : (
        <Circle size={17} style={{ color: C.inkSoft, flexShrink: 0 }} />
      )}
      <span className="text-sm" style={{ color: C.ink, ...fontBody }}>
        {label}
      </span>
    </button>
  );
}

/* ---------- Main App ---------- */
export default function App() {
  const [suppliers, setSuppliers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("dashboard");
  const [selectedId, setSelectedId] = useState(null);
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [showAddTx, setShowAddTx] = useState(false);
  const [saveState, setSaveState] = useState("idle");

  // Load persisted data once
  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY);
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          setSuppliers(parsed.suppliers || []);
          setTransactions(parsed.transactions || []);
        } else {
          setSuppliers(seedSuppliers);
          setTransactions(seedTransactions);
        }
      } catch (e) {
        setSuppliers(seedSuppliers);
        setTransactions(seedTransactions);
      }
      setLoaded(true);
    })();
  }, []);

  // Persist on change
  useEffect(() => {
    if (!loaded) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      try {
        await window.storage.set(STORAGE_KEY, JSON.stringify({ suppliers, transactions }));
        setSaveState("saved");
      } catch (e) {
        setSaveState("error");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [suppliers, transactions, loaded]);

  const statsById = useMemo(() => {
    const m = {};
    suppliers.forEach((s) => (m[s.id] = supplierStats(s, transactions)));
    return m;
  }, [suppliers, transactions]);

  const flagged = suppliers.filter((s) => statsById[s.id]?.requiresVerification);
  const incomplete = flagged.filter((s) => statsById[s.id]?.status === "incomplete");
  const complete = flagged.filter((s) => statsById[s.id]?.status === "complete");

  const daysLeft = Math.max(0, Math.ceil((DEADLINE - new Date()) / 86400000));

  function addSupplier(data) {
    setSuppliers((prev) => [
      ...prev,
      { id: uid(), verification: emptyVerification(), ...data },
    ]);
  }
  function addTransaction(data) {
    setTransactions((prev) => [...prev, { id: uid(), ...data }]);
  }
  function updateSupplier(id, patch) {
    setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }
  function updateVerification(id, patch) {
    setSuppliers((prev) =>
      prev.map((s) => (s.id === id ? { ...s, verification: { ...s.verification, ...patch } } : s))
    );
  }
  function deleteSupplier(id) {
    setSuppliers((prev) => prev.filter((s) => s.id !== id));
    setTransactions((prev) => prev.filter((t) => t.supplierId !== id));
    if (selectedId === id) setSelectedId(null);
  }
  function deleteTransaction(id) {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }

  if (!loaded) {
    return (
      <div className="w-full h-full flex items-center justify-center py-24" style={{ background: C.bg }}>
        <Loader2 className="animate-spin" style={{ color: C.gold }} size={22} />
      </div>
    );
  }

  const selected = suppliers.find((s) => s.id === selectedId);

  return (
    <div className="w-full min-h-[700px]" style={{ background: C.bg, ...fontBody }}>
      <style>{FONT_IMPORT}</style>

      {/* Header */}
      <div className="border-b" style={{ borderColor: C.line, background: C.surface }}>
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center"
                style={{ background: C.ink }}
              >
                <ShieldCheck size={18} color={C.goldSoft} />
              </div>
              <div>
                <div className="text-lg font-semibold leading-tight" style={{ ...fontDisplay, color: C.ink }}>
                  Supplier Due Diligence Register
                </div>
                <div className="text-xs" style={{ color: C.inkSoft }}>
                  FTA Decision No. 13 of 2026 &middot; VAT Input compliance
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div
              className="px-3.5 py-2 rounded-lg text-right"
              style={{ background: C.goldSoft }}
            >
              <div className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: C.gold }}>
                Effective 1 Oct 2026
              </div>
              <div className="text-sm font-semibold" style={{ color: C.ink, ...fontMono }}>
                {daysLeft} days remaining
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-6xl mx-auto px-6 flex gap-1">
          {[
            { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
            { id: "suppliers", label: "Suppliers", Icon: Users },
            { id: "transactions", label: "Transactions", Icon: Receipt },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                setSelectedId(null);
              }}
              className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors"
              style={{
                borderColor: tab === t.id ? C.gold : "transparent",
                color: tab === t.id ? C.ink : C.inkSoft,
              }}
            >
              <t.Icon size={15} />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-7">
        {tab === "dashboard" && (
          <Dashboard
            suppliers={suppliers}
            statsById={statsById}
            flagged={flagged}
            incomplete={incomplete}
            complete={complete}
            onOpenSupplier={(id) => {
              setTab("suppliers");
              setSelectedId(id);
            }}
          />
        )}

        {tab === "suppliers" && !selected && (
          <SuppliersList
            suppliers={suppliers}
            statsById={statsById}
            onOpen={setSelectedId}
            onAdd={() => setShowAddSupplier(true)}
            onDelete={deleteSupplier}
          />
        )}

        {tab === "suppliers" && selected && (
          <SupplierDetail
            supplier={selected}
            stats={statsById[selected.id]}
            onBack={() => setSelectedId(null)}
            onUpdateSupplier={updateSupplier}
            onUpdateVerification={updateVerification}
          />
        )}

        {tab === "transactions" && (
          <TransactionsList
            transactions={transactions}
            suppliers={suppliers}
            onAdd={() => setShowAddTx(true)}
            onDelete={deleteTransaction}
          />
        )}
      </div>

      {showAddSupplier && (
        <AddSupplierModal
          onClose={() => setShowAddSupplier(false)}
          onSave={(d) => {
            addSupplier(d);
            setShowAddSupplier(false);
          }}
        />
      )}
      {showAddTx && (
        <AddTransactionModal
          suppliers={suppliers}
          onClose={() => setShowAddTx(false)}
          onSave={(d) => {
            addTransaction(d);
            setShowAddTx(false);
          }}
        />
      )}

      <div className="max-w-6xl mx-auto px-6 pb-6 flex justify-end">
        <span className="text-[11px]" style={{ color: C.inkSoft }}>
          {saveState === "saving" ? "Saving…" : saveState === "saved" ? "All changes saved" : ""}
        </span>
      </div>
    </div>
  );
}

/* ---------- Dashboard ---------- */
function Dashboard({ suppliers, statsById, flagged, incomplete, complete, onOpenSupplier }) {
  const cards = [
    { label: "Total suppliers", value: suppliers.length, color: C.ink },
    { label: "Flagged for due diligence", value: flagged.length, color: C.gold },
    { label: "Verification complete", value: complete.length, color: C.success },
    { label: "Action needed", value: incomplete.length, color: C.danger },
  ];

  return (
    <div className="flex flex-col gap-7">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl p-4"
            style={{ background: C.surface, border: `1px solid ${C.line}` }}
          >
            <div className="text-xs font-medium" style={{ color: C.inkSoft }}>
              {c.label}
            </div>
            <div className="text-3xl font-semibold mt-1" style={{ ...fontDisplay, color: c.color }}>
              {c.value}
            </div>
          </div>
        ))}
      </div>

      <div>
        <h2 className="text-base font-semibold mb-3" style={{ ...fontDisplay, color: C.ink }}>
          Suppliers needing attention
        </h2>
        {incomplete.length === 0 ? (
          <div
            className="rounded-xl p-6 text-center text-sm"
            style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.inkSoft }}
          >
            No outstanding verification gaps right now.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {incomplete.map((s) => {
              const st = statsById[s.id];
              return (
                <button
                  key={s.id}
                  onClick={() => onOpenSupplier(s.id)}
                  className="w-full flex items-center justify-between gap-4 rounded-xl px-4 py-3.5 text-left transition-colors hover:brightness-[0.98]"
                  style={{ background: C.surface, border: `1px solid ${C.line}` }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {s.type === "individual" ? (
                      <User size={16} style={{ color: C.inkSoft, flexShrink: 0 }} />
                    ) : (
                      <Building2 size={16} style={{ color: C.inkSoft, flexShrink: 0 }} />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate" style={{ color: C.ink }}>
                        {s.name}
                      </div>
                      <div className="text-xs" style={{ color: C.inkSoft, ...fontMono }}>
                        12-mo total {fmtAED(st.cumulative12mo)}
                        {st.requiresBank ? " · bank confirmation required" : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <StatusChip status={st.status} />
                    <ChevronRight size={16} style={{ color: C.inkSoft }} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Suppliers List ---------- */
function SuppliersList({ suppliers, statsById, onOpen, onAdd, onDelete }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold" style={{ ...fontDisplay, color: C.ink }}>
          Suppliers
        </h2>
        <button
          onClick={onAdd}
          className="flex items-center gap-1.5 text-sm font-medium px-3.5 py-2 rounded-lg"
          style={{ background: C.ink, color: C.goldSoft }}
        >
          <Plus size={15} /> Add supplier
        </button>
      </div>

      {suppliers.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center text-sm"
          style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.inkSoft }}
        >
          No suppliers yet. Add your first supplier to begin tracking due diligence.
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.line}`, background: C.surface }}>
          {suppliers.map((s, i) => {
            const st = statsById[s.id];
            return (
              <div
                key={s.id}
                className="flex items-center justify-between gap-4 px-4 py-3.5 group cursor-pointer"
                style={{ borderTop: i === 0 ? "none" : `1px solid ${C.lineSoft}` }}
                onClick={() => onOpen(s.id)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {s.type === "individual" ? (
                    <User size={16} style={{ color: C.inkSoft, flexShrink: 0 }} />
                  ) : (
                    <Building2 size={16} style={{ color: C.inkSoft, flexShrink: 0 }} />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color: C.ink }}>
                      {s.name}
                    </div>
                    <div className="text-xs" style={{ color: C.inkSoft, ...fontMono }}>
                      {fmtAED(st.cumulative12mo)} / 12mo &middot; risk: {s.riskRating || "—"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <StatusChip status={st.status} />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(s.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-md"
                    style={{ color: C.danger }}
                  >
                    <Trash2 size={14} />
                  </button>
                  <ChevronRight size={16} style={{ color: C.inkSoft }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Supplier Detail ---------- */
function SupplierDetail({ supplier, stats, onBack, onUpdateSupplier, onUpdateVerification }) {
  const v = supplier.verification || emptyVerification();
  return (
    <div>
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm font-medium mb-4"
        style={{ color: C.inkSoft }}
      >
        <ChevronLeft size={15} /> Back to suppliers
      </button>

      <div className="grid md:grid-cols-3 gap-5">
        <div className="md:col-span-2 flex flex-col gap-5">
          <div className="rounded-xl p-5" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                {supplier.type === "individual" ? (
                  <User size={18} style={{ color: C.inkSoft }} />
                ) : (
                  <Building2 size={18} style={{ color: C.inkSoft }} />
                )}
                <h2 className="text-lg font-semibold" style={{ ...fontDisplay, color: C.ink }}>
                  {supplier.name}
                </h2>
              </div>
              <StatusChip status={stats.status} />
            </div>
            <p className="text-xs" style={{ color: C.inkSoft }}>
              {supplier.type === "individual" ? "Individual supplier" : "Company / legal entity"}
            </p>

            <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
              <div>
                <div className="text-xs font-medium" style={{ color: C.inkSoft }}>
                  ID / incorporation document
                </div>
                <div style={{ color: C.ink }}>{supplier.idDoc || "—"}</div>
              </div>
              <div>
                <div className="text-xs font-medium" style={{ color: C.inkSoft }}>
                  Document expiry
                </div>
                <div style={{ color: C.ink }}>{supplier.idExpiry || "—"}</div>
              </div>
              {supplier.type === "company" && (
                <>
                  <div>
                    <div className="text-xs font-medium" style={{ color: C.inkSoft }}>
                      Authorised representative
                    </div>
                    <div style={{ color: C.ink }}>{supplier.repName || "—"}</div>
                  </div>
                  <div>
                    <div className="text-xs font-medium" style={{ color: C.inkSoft }}>
                      Representative ID
                    </div>
                    <div style={{ color: C.ink }}>{supplier.repIdDoc || "—"}</div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Verification checklist */}
          <div className="rounded-xl p-5" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
            <h3 className="text-sm font-semibold mb-3" style={{ ...fontDisplay, color: C.ink }}>
              Verification checklist
            </h3>
            {!stats.requiresVerification && (
              <div
                className="mb-3 text-xs px-3 py-2 rounded-lg"
                style={{ background: C.slateChip, color: C.inkSoft }}
              >
                This supplier is currently below the AED 10,000 / AED 100,000 thresholds — due diligence is not yet required.
              </div>
            )}
            <div className="grid gap-2">
              <Checkline
                checked={v.idVerified}
                onChange={(val) => onUpdateVerification(supplier.id, { idVerified: val })}
                label="Identity / existence verified (ID or incorporation document on file)"
              />
              {supplier.type === "company" && (
                <Checkline
                  checked={v.repVerified}
                  onChange={(val) => onUpdateVerification(supplier.id, { repVerified: val })}
                  label="Authorised representative identity verified"
                />
              )}
              <Checkline
                checked={v.meetingDone}
                onChange={(val) => onUpdateVerification(supplier.id, { meetingDone: val })}
                label="Met supplier physically or virtually before supply"
              />
              <Checkline
                checked={v.transactionGenuine}
                onChange={(val) => onUpdateVerification(supplier.id, { transactionGenuine: val })}
                label="Transaction verified as genuine, commercially reasonable and documented"
              />
              <Checkline
                checked={v.activityMatch}
                onChange={(val) => onUpdateVerification(supplier.id, { activityMatch: val })}
                label="Goods/services consistent with supplier's business activity"
              />
              {stats.requiresBank && (
                <Checkline
                  checked={v.bankConfirmed}
                  onChange={(val) => onUpdateVerification(supplier.id, { bankConfirmed: val })}
                  label="Confirmed supplier holds a UAE-authorised bank account (required, over AED 375,000)"
                />
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4 mt-4">
              <Field label="Meeting date">
                <input
                  type="date"
                  style={inputStyle}
                  value={v.meetingDate}
                  onChange={(e) => onUpdateVerification(supplier.id, { meetingDate: e.target.value })}
                />
              </Field>
              <Field label="Meeting type">
                <select
                  style={inputStyle}
                  value={v.meetingType}
                  onChange={(e) => onUpdateVerification(supplier.id, { meetingType: e.target.value })}
                >
                  <option value="">Select…</option>
                  <option value="Physical">Physical</option>
                  <option value="Virtual">Virtual</option>
                </select>
              </Field>
              <Field label="Risk rating">
                <select
                  style={inputStyle}
                  value={supplier.riskRating || ""}
                  onChange={(e) => onUpdateSupplier(supplier.id, { riskRating: e.target.value })}
                >
                  <option value="">Select…</option>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </Field>
              <Field label="Responsible person">
                <input
                  style={inputStyle}
                  value={v.responsiblePerson}
                  placeholder="Name"
                  onChange={(e) => onUpdateVerification(supplier.id, { responsiblePerson: e.target.value })}
                />
              </Field>
            </div>
            <div className="mt-4">
              <Field label="Notes / supporting evidence">
                <textarea
                  style={{ ...inputStyle, minHeight: 70, resize: "vertical" }}
                  value={v.notes}
                  placeholder="Reference documents held, risk observations, etc."
                  onChange={(e) => onUpdateVerification(supplier.id, { notes: e.target.value })}
                />
              </Field>
            </div>
          </div>
        </div>

        {/* Threshold panel */}
        <div className="rounded-xl p-5 h-fit" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
          <h3 className="text-sm font-semibold mb-1" style={{ ...fontDisplay, color: C.ink }}>
            Threshold position
          </h3>
          <div className="text-xs mb-4" style={{ color: C.inkSoft }}>
            Rolling 12-month cumulative: <span style={{ ...fontMono, color: C.ink }}>{fmtAED(stats.cumulative12mo)}</span>
          </div>
          <ThresholdLadder cumulative12mo={stats.cumulative12mo} maxSingle={stats.maxSingle} requiresBank={stats.requiresBank} />
          <div className="mt-5 pt-4 text-xs" style={{ borderTop: `1px solid ${C.lineSoft}`, color: C.inkSoft }}>
            Largest single transaction: <span style={{ ...fontMono, color: C.ink }}>{fmtAED(stats.maxSingle)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Transactions ---------- */
function TransactionsList({ transactions, suppliers, onAdd, onDelete }) {
  const supplierName = (id) => suppliers.find((s) => s.id === id)?.name || "Unknown supplier";
  const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold" style={{ ...fontDisplay, color: C.ink }}>
          Transactions
        </h2>
        <button
          onClick={onAdd}
          disabled={suppliers.length === 0}
          className="flex items-center gap-1.5 text-sm font-medium px-3.5 py-2 rounded-lg disabled:opacity-40"
          style={{ background: C.ink, color: C.goldSoft }}
        >
          <Plus size={15} /> Log transaction
        </button>
      </div>

      {sorted.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center text-sm"
          style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.inkSoft }}
        >
          No transactions logged yet.
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.line}`, background: C.surface }}>
          {sorted.map((t, i) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-4 px-4 py-3.5 group"
              style={{ borderTop: i === 0 ? "none" : `1px solid ${C.lineSoft}` }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText size={16} style={{ color: C.inkSoft, flexShrink: 0 }} />
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate" style={{ color: C.ink }}>
                    {t.description || "Untitled transaction"}
                  </div>
                  <div className="text-xs truncate" style={{ color: C.inkSoft }}>
                    {supplierName(t.supplierId)} &middot; {t.date} &middot; {t.paymentMethod}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <span
                  className="text-sm font-semibold"
                  style={{ ...fontMono, color: Number(t.amount) > THRESH_SINGLE ? C.gold : C.ink }}
                >
                  {fmtAED(t.amount)}
                </span>
                <button
                  onClick={() => onDelete(t.id)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-md"
                  style={{ color: C.danger }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Modals ---------- */
function ModalShell({ title, onClose, children }) {
  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4 z-50"
      style={{ background: "rgba(21,34,56,0.45)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl p-6 max-h-[85vh] overflow-y-auto"
        style={{ background: C.surface }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold" style={{ ...fontDisplay, color: C.ink }}>
            {title}
          </h3>
          <button onClick={onClose} style={{ color: C.inkSoft }}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AddSupplierModal({ onClose, onSave }) {
  const [type, setType] = useState("company");
  const [name, setName] = useState("");
  const [idDoc, setIdDoc] = useState("");
  const [idExpiry, setIdExpiry] = useState("");
  const [repName, setRepName] = useState("");
  const [repIdDoc, setRepIdDoc] = useState("");
  const [riskRating, setRiskRating] = useState("");

  const canSave = name.trim().length > 0;

  return (
    <ModalShell title="Add supplier" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Field label="Supplier type">
          <div className="flex gap-2">
            {["company", "individual"].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setType(opt)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium capitalize"
                style={{
                  background: type === opt ? C.ink : C.lineSoft,
                  color: type === opt ? C.goldSoft : C.inkSoft,
                }}
              >
                {opt === "individual" ? <User size={14} /> : <Building2 size={14} />}
                {opt}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Supplier name">
          <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Company or individual name" />
        </Field>
        <Field label={type === "individual" ? "Emirates ID / passport number" : "Trade license / incorporation document"}>
          <input style={inputStyle} value={idDoc} onChange={(e) => setIdDoc(e.target.value)} />
        </Field>
        <Field label="Document expiry">
          <input type="date" style={inputStyle} value={idExpiry} onChange={(e) => setIdExpiry(e.target.value)} />
        </Field>
        {type === "company" && (
          <>
            <Field label="Authorised representative name">
              <input style={inputStyle} value={repName} onChange={(e) => setRepName(e.target.value)} />
            </Field>
            <Field label="Representative ID (Emirates ID / passport)">
              <input style={inputStyle} value={repIdDoc} onChange={(e) => setRepIdDoc(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Initial risk rating">
          <select style={inputStyle} value={riskRating} onChange={(e) => setRiskRating(e.target.value)}>
            <option value="">Select…</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
        </Field>
        <button
          disabled={!canSave}
          onClick={() => onSave({ type, name, idDoc, idExpiry, repName, repIdDoc, riskRating })}
          className="mt-1 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-40"
          style={{ background: C.ink, color: C.goldSoft }}
        >
          Save supplier
        </button>
      </div>
    </ModalShell>
  );
}

function AddTransactionModal({ suppliers, onClose, onSave }) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Bank transfer");

  const canSave = supplierId && amount && Number(amount) > 0;

  return (
    <ModalShell title="Log transaction" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Field label="Supplier">
          <select style={inputStyle} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Amount (excl. VAT, AED)">
          <input
            type="number"
            style={inputStyle}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
          />
        </Field>
        <Field label="Date">
          <input type="date" style={inputStyle} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Description">
          <input style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Goods or services supplied" />
        </Field>
        <Field label="Payment method">
          <select style={inputStyle} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
            <option>Bank transfer</option>
            <option>Cheque</option>
            <option>Cash</option>
            <option>Card</option>
          </select>
        </Field>
        <button
          disabled={!canSave}
          onClick={() => onSave({ supplierId, date, amount: Number(amount), description, paymentMethod })}
          className="mt-1 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-40"
          style={{ background: C.ink, color: C.goldSoft }}
        >
          Save transaction
        </button>
      </div>
    </ModalShell>
  );
}
