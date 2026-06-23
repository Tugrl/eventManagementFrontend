import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { financeApi } from "../api/financeApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type {
  AccountType,
  FinancialAccount,
  FinancialAccountRequest,
  FinancialCategory,
  FinancialCategoryRequest,
  FinancialCategoryType,
  FinancialScope,
  OperationGroup,
  RevenueChannel,
  RevenueChannelRequest,
  RevenueChannelType
} from "../types/finance";
import { formatMoney } from "../utils";

const accountTypes: { value: AccountType; label: string }[] = [
  { value: "CASH", label: "Kasa" },
  { value: "BANK", label: "Banka" },
  { value: "CARD", label: "POS / Kart" },
  { value: "OTHER", label: "Diğer" }
];

const categoryTypes: { value: FinancialCategoryType; label: string }[] = [
  { value: "INCOME", label: "Gelir" },
  { value: "EXPENSE", label: "Gider" }
];

const scopes: { value: FinancialScope; label: string }[] = [
  { value: "COMPANY", label: "Şirket" },
  { value: "EVENT", label: "Etkinlik" },
  { value: "BOTH", label: "İkisi" }
];

const operationGroups: { value: OperationGroup; label: string }[] = [
  { value: "GENERAL_EXPENSE", label: "Genel gider" },
  { value: "FIXED_STAFF", label: "Sabit personel" },
  { value: "EXTRA_STAFF", label: "Ek personel" },
  { value: "INVENTORY_CONSUMPTION", label: "Stok tuketim" },
  { value: "INVENTORY_WASTE", label: "Stok fire" },
  { value: "CURRENT_ACCOUNT", label: "Cari" },
  { value: "RESERVATION_DEPOSIT", label: "Rezervasyon kaporasi" },
  { value: "RESERVATION_BALANCE", label: "Rezervasyon kalan odeme" },
  { value: "EVENT_REVENUE", label: "Etkinlik geliri" },
  { value: "EVENT_EXPENSE", label: "Etkinlik gideri" },
  { value: "OTHER", label: "Diger" }
];

const channelTypes: { value: RevenueChannelType; label: string }[] = [
  { value: "DIRECT_SALE", label: "Direkt satış" },
  { value: "TICKET_PLATFORM", label: "Bilet platformu" },
  { value: "PARKING", label: "Otopark" },
  { value: "SERVICE_FEE", label: "Servis ücreti" },
  { value: "EXTRA_SALE", label: "Ekstra satış" },
  { value: "CURRENT_ACCOUNT", label: "Cari hesap" },
  { value: "OTHER", label: "Diğer" }
];

const initialCategory: FinancialCategoryRequest = {
  name: "",
  categoryType: "EXPENSE",
  scope: "BOTH",
  operationGroup: "OTHER",
  parentId: null,
  description: ""
};

const initialAccount: FinancialAccountRequest = {
  name: "",
  accountType: "CASH",
  openingBalance: 0,
  isDefault: false
};

const initialChannel: RevenueChannelRequest = {
  name: "",
  channelType: "DIRECT_SALE",
  sortOrder: 0
};

const recommendedCategoryBlueprint = [
  { title: "Genel Giderler", hint: "Kira, fatura, satin alma, teknik, temizlik", scope: "COMPANY" },
  { title: "Sabit Personel", hint: "Maas, gunluk ekip maliyeti, vardiya baz maliyet", scope: "BOTH" },
  { title: "Ek Personel", hint: "Part-time, gece bazli ek ekip, destek ekip", scope: "BOTH" },
  { title: "Stok Tuketim", hint: "Etkinlikte kullanilan urun maliyeti", scope: "BOTH" },
  { title: "Stok Fire", hint: "Zayi, ikram, kayip, acik sise farklari", scope: "BOTH" },
  { title: "Cari", hint: "Tedarikci odemesi ve musteri tahsilati", scope: "BOTH" },
  { title: "Rezervasyon Kaporasi", hint: "Telefon veya banka uzerinden alinan on odeme", scope: "EVENT" },
  { title: "Etkinlik Geliri", hint: "Bilet, kapi satisi, masa satisi, sponsor", scope: "EVENT" }
] as const;

export function FinanceSettingsPage() {
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [channels, setChannels] = useState<RevenueChannel[]>([]);
  const [accountForm, setAccountForm] = useState<FinancialAccountRequest>(initialAccount);
  const [categoryForm, setCategoryForm] = useState<FinancialCategoryRequest>(initialCategory);
  const [channelForm, setChannelForm] = useState<RevenueChannelRequest>(initialChannel);
  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [editingChannelId, setEditingChannelId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const setupCards = useMemo(() => ([
    { title: "Hesaplar", value: `${accounts.length}`, hint: "Kasa, banka, POS" },
    { title: "Kategoriler", value: `${categories.length}`, hint: "Gelir ve gider basliklari" },
    { title: "Gelir kanallari", value: `${channels.length}`, hint: "Direkt satis, platform, diger" }
  ]), [accounts.length, categories.length, channels.length]);

  const operationalLinks = [
    { to: "/company-expenses", title: "Genel giderler", hint: "Sirket ana gider kalemlerini yonet" },
    { to: "/staff", title: "Personel", hint: "Sabit ve ek personel akisini yonet" },
    { to: "/inventory", title: "Stok ve fire", hint: "Tuketim, fire ve kisi basi maliyet" },
    { to: "/contacts", title: "Cari kartlar", hint: "Musteri ve tedarikci bakiyeleri" }
  ];

  const load = async () => {
    const [accountRes, categoryRes, channelRes] = await Promise.all([financeApi.accounts(), financeApi.categories(), financeApi.revenueChannels()]);
    setAccounts((accountRes.data as ApiResponse<FinancialAccount[]>).data);
    setCategories((categoryRes.data as ApiResponse<FinancialCategory[]>).data);
    setChannels((channelRes.data as ApiResponse<RevenueChannel[]>).data);
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const saveAccount = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...accountForm,
        openingBalance: Number(accountForm.openingBalance || 0),
        isDefault: Boolean(accountForm.isDefault)
      };
      if (editingAccountId) await financeApi.updateAccount(editingAccountId, payload);
      else await financeApi.createAccount(payload);
      setAccountForm(initialAccount);
      setEditingAccountId(null);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const saveCategory = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...categoryForm,
        parentId: categoryForm.parentId || null,
        description: categoryForm.description || null
      };
      if (editingCategoryId) await financeApi.updateCategory(editingCategoryId, payload);
      else await financeApi.createCategory(payload);
      setCategoryForm(initialCategory);
      setEditingCategoryId(null);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const saveChannel = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = { ...channelForm, sortOrder: Number(channelForm.sortOrder || 0) };
      if (editingChannelId) await financeApi.updateRevenueChannel(editingChannelId, payload);
      else await financeApi.createRevenueChannel(payload);
      setChannelForm(initialChannel);
      setEditingChannelId(null);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const editAccount = (row: FinancialAccount) => {
    setEditingAccountId(row.id);
    setAccountForm({
      name: row.name,
      accountType: row.accountType,
      openingBalance: row.openingBalance,
      isDefault: row.isDefault
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const editCategory = (row: FinancialCategory) => {
    setEditingCategoryId(row.id);
    setCategoryForm({
      parentId: row.parentId,
      name: row.name,
      categoryType: row.categoryType,
      scope: row.scope,
      operationGroup: row.operationGroup,
      description: row.description || ""
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const editChannel = (row: RevenueChannel) => {
    setEditingChannelId(row.id);
    setChannelForm({
      name: row.name,
      channelType: row.channelType,
      sortOrder: row.sortOrder
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteAccount = async (row: FinancialAccount) => {
    if (!window.confirm(`${row.name} silinsin mi?`)) return;
    setError("");
    try {
      await financeApi.deleteAccount(row.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const deleteCategory = async (row: FinancialCategory) => {
    if (!window.confirm(`${row.name} silinsin mi?`)) return;
    setError("");
    try {
      await financeApi.deleteCategory(row.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const deleteChannel = async (row: RevenueChannel) => {
    if (!window.confirm(`${row.name} silinsin mi?`)) return;
    setError("");
    try {
      await financeApi.deleteRevenueChannel(row.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Finans Ayarları</div>
          <h2 className="page-title">Gelir kanalları ve kategoriler</h2>
          <p className="page-subtitle">Mekan kendi gelir kırılımlarını ve gider kategorilerini burada yönetir.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-xl font-black">Ayar merkezi</h3>
            <p className="text-sm text-slate-500">Burada tanimlar var; operasyonel listeler ise kendi ekranlarinda. Bu ayrim arayuzu daha sade tutar.</p>
          </div>
          <Link to="/reports" className="btn-secondary">Raporlara git</Link>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {setupCards.map((card) => (
            <div key={card.title} className="rounded-3xl border border-stone-200 bg-white p-4">
              <div className="text-sm font-bold text-slate-500">{card.title}</div>
              <div className="mt-2 text-2xl font-black text-slate-950">{card.value}</div>
              <div className="mt-1 text-xs text-slate-500">{card.hint}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {operationalLinks.map((item) => (
            <Link key={item.to} to={item.to} className="rounded-3xl border border-stone-200 bg-stone-50 p-4 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md">
              <div className="font-black text-slate-950">{item.title}</div>
              <div className="mt-1 text-sm text-slate-500">{item.hint}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Onerilen kategori omurgasi</h3>
          <p className="text-sm text-slate-500">Musteri gorusmesine gore ilk kurulmasi tavsiye edilen ana kalemler bunlar. Kategorileri acarken once bu iskeleti baz alin.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {recommendedCategoryBlueprint.map((item) => (
            <div key={item.title} className="rounded-3xl border border-stone-200 bg-stone-50 p-4">
              <div className="font-black text-slate-950">{item.title}</div>
              <div className="mt-1 text-sm text-slate-500">{item.hint}</div>
              <div className="mt-3 text-xs font-bold uppercase tracking-[0.16em] text-amber-700">{scopeLabel(item.scope)}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-black">{editingAccountId ? "Hesabı düzenle" : "Hesap ekle"}</h3>
            <p className="text-sm text-slate-500">Kasa, banka ve POS hesaplarını burada yönetin.</p>
          </div>
          {editingAccountId && <button className="btn-secondary" onClick={() => { setEditingAccountId(null); setAccountForm(initialAccount); }}>Vazgeç</button>}
        </div>
        <form onSubmit={saveAccount} className="form-grid">
          <Field label="Ad">
            <input className="input-field" value={accountForm.name} onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })} required />
          </Field>
          <Field label="Tip">
            <select className="input-field" value={accountForm.accountType} onChange={(e) => setAccountForm({ ...accountForm, accountType: e.target.value as AccountType })}>
              {accountTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </Field>
          <Field label="Açılış bakiyesi">
            <input className="input-field" type="number" min="0" step="0.01" value={accountForm.openingBalance} onChange={(e) => setAccountForm({ ...accountForm, openingBalance: Number(e.target.value) })} />
          </Field>
          <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700">
            <input type="checkbox" checked={Boolean(accountForm.isDefault)} onChange={(e) => setAccountForm({ ...accountForm, isDefault: e.target.checked })} />
            Varsayılan hesap
          </label>
          <button disabled={loading} className="btn-primary xl:col-span-4">{editingAccountId ? "Hesabı kaydet" : "Hesap ekle"}</button>
        </form>
      </section>

      <section className="section-card">
        <h3 className="mb-4 text-xl font-black">Hesaplar</h3>
        {accounts.length === 0 ? (
          <div className="empty-state">Hesap bulunamadı.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ad</th>
                  <th>Tip</th>
                  <th>Açılış</th>
                  <th>Güncel bakiye</th>
                  <th>İşlem</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((row) => (
                  <tr key={row.id}>
                    <td><div className="font-bold text-slate-950">{row.name}</div><div className="text-xs text-slate-500">{row.isDefault ? "Varsayılan" : "-"}</div></td>
                    <td>{accountLabel(row.accountType)}</td>
                    <td>{formatMoney(row.openingBalance)}</td>
                    <td>{formatMoney(row.currentBalance)}</td>
                    <td><div className="flex flex-wrap gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => editAccount(row)}>Düzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-50" disabled={row.isDefault} onClick={() => deleteAccount(row)}>Sil</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-black">{editingCategoryId ? "Kategoriyi düzenle" : "Kategori ekle"}</h3>
              <p className="text-sm text-slate-500">Gelir veya gider kategorisi oluşturun.</p>
            </div>
            {editingCategoryId && <button className="btn-secondary" onClick={() => { setEditingCategoryId(null); setCategoryForm(initialCategory); }}>Vazgeç</button>}
          </div>
          <form onSubmit={saveCategory} className="form-grid">
            <Field label="Ad">
              <input className="input-field" value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} required />
            </Field>
            <Field label="Tip">
              <select className="input-field" value={categoryForm.categoryType} onChange={(e) => setCategoryForm({ ...categoryForm, categoryType: e.target.value as FinancialCategoryType })}>
                {categoryTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </Field>
            <Field label="Kapsam">
              <select className="input-field" value={categoryForm.scope} onChange={(e) => setCategoryForm({ ...categoryForm, scope: e.target.value as FinancialScope })}>
                {scopes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </Field>
            <Field label="Operasyon grubu">
              <select className="input-field" value={categoryForm.operationGroup} onChange={(e) => setCategoryForm({ ...categoryForm, operationGroup: e.target.value as OperationGroup })}>
                {operationGroups.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </Field>
            <Field label="Üst kategori">
              <select className="input-field" value={categoryForm.parentId ?? ""} onChange={(e) => setCategoryForm({ ...categoryForm, parentId: Number(e.target.value) || null })}>
                <option value="">Yok</option>
                {categories.filter((item) => item.id !== editingCategoryId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <label className="block xl:col-span-4">
              <span className="field-label">Açıklama</span>
              <input className="input-field" value={categoryForm.description ?? ""} onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })} />
            </label>
            <button disabled={loading} className="btn-primary xl:col-span-4">{editingCategoryId ? "Kategoriyi kaydet" : "Kategori ekle"}</button>
          </form>
        </section>

        <section className="section-card">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-black">{editingChannelId ? "Kanalı düzenle" : "Gelir kanalı ekle"}</h3>
              <p className="text-sm text-slate-500">Bilet platformu, direkt satış veya özel gelir kırılımı ekleyin.</p>
            </div>
            {editingChannelId && <button className="btn-secondary" onClick={() => { setEditingChannelId(null); setChannelForm(initialChannel); }}>Vazgeç</button>}
          </div>
          <form onSubmit={saveChannel} className="form-grid">
            <Field label="Ad">
              <input className="input-field" value={channelForm.name} onChange={(e) => setChannelForm({ ...channelForm, name: e.target.value })} required />
            </Field>
            <Field label="Tip">
              <select className="input-field" value={channelForm.channelType} onChange={(e) => setChannelForm({ ...channelForm, channelType: e.target.value as RevenueChannelType })}>
                {channelTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </Field>
            <Field label="Sıra">
              <input className="input-field" type="number" value={channelForm.sortOrder ?? 0} onChange={(e) => setChannelForm({ ...channelForm, sortOrder: Number(e.target.value) })} />
            </Field>
            <button disabled={loading} className="btn-primary xl:col-span-4">{editingChannelId ? "Kanalı kaydet" : "Kanal ekle"}</button>
          </form>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Kategoriler</h3>
          {categories.length === 0 ? (
            <div className="empty-state">Kategori bulunamadı.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ad</th>
                    <th>Tip</th>
                    <th>Kapsam</th>
                    <th>Grup</th>
                    <th>İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((row) => (
                    <tr key={row.id}>
                      <td><div className="font-bold text-slate-950">{row.name}</div><div className="text-xs text-slate-500">{row.isDefault ? "Varsayılan" : row.description || "-"}</div></td>
                      <td>{typeLabel(row.categoryType)}</td>
                      <td>{scopeLabel(row.scope)}</td>
                      <td>{operationGroupLabel(row.operationGroup)}</td>
                      <td><div className="flex flex-wrap gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => editCategory(row)}>Düzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deleteCategory(row)}>Sil</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Gelir kanalları</h3>
          {channels.length === 0 ? (
            <div className="empty-state">Gelir kanalı bulunamadı.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ad</th>
                    <th>Tip</th>
                    <th>Sıra</th>
                    <th>İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {channels.map((row) => (
                    <tr key={row.id}>
                      <td><div className="font-bold text-slate-950">{row.name}</div><div className="text-xs text-slate-500">{row.isDefault ? "Varsayılan" : "-"}</div></td>
                      <td>{channelLabel(row.channelType)}</td>
                      <td>{row.sortOrder}</td>
                      <td><div className="flex flex-wrap gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => editChannel(row)}>Düzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deleteChannel(row)}>Sil</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function typeLabel(value: FinancialCategoryType) {
  return categoryTypes.find((item) => item.value === value)?.label ?? value;
}

function accountLabel(value: AccountType) {
  return accountTypes.find((item) => item.value === value)?.label ?? value;
}

function scopeLabel(value: FinancialScope) {
  return scopes.find((item) => item.value === value)?.label ?? value;
}

function operationGroupLabel(value: OperationGroup) {
  return operationGroups.find((item) => item.value === value)?.label ?? value;
}

function channelLabel(value: RevenueChannelType) {
  return channelTypes.find((item) => item.value === value)?.label ?? value;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}
