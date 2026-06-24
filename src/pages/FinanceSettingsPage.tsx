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
  RevenueChannelType,
} from "../types/finance";
import { formatMoney } from "../utils";
import { SelectBox, type SelectBoxOption } from "../components/ui/SelectBox";

type SettingsTab = "overview" | "accounts" | "categories" | "channels";

const settingsTabs: Array<{
  value: SettingsTab;
  title: string;
  hint: string;
}> = [
  {
    value: "overview",
    title: "Genel Bakış",
    hint: "Ayar özeti ve kısayollar",
  },
  {
    value: "accounts",
    title: "Hesaplar",
    hint: "Kasa, banka ve POS",
  },
  {
    value: "categories",
    title: "Kategoriler",
    hint: "Gelir ve gider başlıkları",
  },
  {
    value: "channels",
    title: "Gelir Kanalları",
    hint: "Bilet, otopark, servis",
  },
];

const accountTypes: SelectBoxOption<AccountType>[] = [
  { value: "CASH", label: "Kasa", description: "Nakit kasa hesabı" },
  { value: "BANK", label: "Banka", description: "Banka veya havale hesabı" },
  { value: "CARD", label: "POS / Kart", description: "Kart ve POS tahsilat hesabı" },
  { value: "OTHER", label: "Diğer", description: "Diğer hesap tipi" },
];

const categoryTypes: SelectBoxOption<FinancialCategoryType>[] = [
  { value: "INCOME", label: "Gelir" },
  { value: "EXPENSE", label: "Gider" },
];

const scopes: SelectBoxOption<FinancialScope>[] = [
  { value: "COMPANY", label: "Şirket", description: "Genel işletme hareketlerinde kullanılır" },
  { value: "EVENT", label: "Etkinlik", description: "Etkinlik bazlı hareketlerde kullanılır" },
  { value: "BOTH", label: "İkisi", description: "Hem şirket hem etkinlik hareketlerinde kullanılır" },
];

const operationGroups: SelectBoxOption<OperationGroup>[] = [
  { value: "GENERAL_EXPENSE", label: "Genel Gider" },
  { value: "FIXED_STAFF", label: "Sabit Personel" },
  { value: "EXTRA_STAFF", label: "Ek Personel" },
  { value: "INVENTORY_CONSUMPTION", label: "Stok Tüketim" },
  { value: "INVENTORY_WASTE", label: "Stok Fire" },
  { value: "CURRENT_ACCOUNT", label: "Cari" },
  { value: "RESERVATION_DEPOSIT", label: "Rezervasyon Kaporası" },
  { value: "RESERVATION_BALANCE", label: "Rezervasyon Kalan Ödeme" },
  { value: "EVENT_REVENUE", label: "Etkinlik Geliri" },
  { value: "EVENT_EXPENSE", label: "Etkinlik Gideri" },
  { value: "OTHER", label: "Diğer" },
];

const channelTypes: SelectBoxOption<RevenueChannelType>[] = [
  { value: "DIRECT_SALE", label: "Direkt Satış" },
  { value: "TICKET_PLATFORM", label: "Bilet Platformu" },
  { value: "PARKING", label: "Otopark" },
  { value: "SERVICE_FEE", label: "Servis Ücreti" },
  { value: "EXTRA_SALE", label: "Ekstra Satış" },
  { value: "CURRENT_ACCOUNT", label: "Cari Hesap" },
  { value: "OTHER", label: "Diğer" },
];

const initialCategory: FinancialCategoryRequest = {
  name: "",
  categoryType: "EXPENSE",
  scope: "BOTH",
  operationGroup: "OTHER",
  parentId: null,
  description: "",
};

const initialAccount: FinancialAccountRequest = {
  name: "",
  accountType: "CASH",
  openingBalance: 0,
  isDefault: false,
};

const initialChannel: RevenueChannelRequest = {
  name: "",
  channelType: "DIRECT_SALE",
  sortOrder: 0,
};

const recommendedCategoryBlueprint: Array<{
  title: string;
  hint: string;
  scope: FinancialScope;
}> = [
  {
    title: "Genel Giderler",
    hint: "Kira, fatura, satın alma, teknik, temizlik",
    scope: "COMPANY",
  },
  {
    title: "Sabit Personel",
    hint: "Maaş, günlük ekip maliyeti, vardiya baz maliyet",
    scope: "BOTH",
  },
  {
    title: "Ek Personel",
    hint: "Part-time, gece bazlı ek ekip, destek ekip",
    scope: "BOTH",
  },
  {
    title: "Stok Tüketim",
    hint: "Etkinlikte kullanılan ürün maliyeti",
    scope: "BOTH",
  },
  {
    title: "Stok Fire",
    hint: "Zayi, ikram, kayıp, açık şişe farkları",
    scope: "BOTH",
  },
  {
    title: "Cari",
    hint: "Tedarikçi ödemesi ve müşteri tahsilatı",
    scope: "BOTH",
  },
  {
    title: "Rezervasyon Kaporası",
    hint: "Telefon veya banka üzerinden alınan ön ödeme",
    scope: "EVENT",
  },
  {
    title: "Etkinlik Geliri",
    hint: "Bilet, kapı satışı, masa satışı, sponsor",
    scope: "EVENT",
  },
];

export function FinanceSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("overview");

  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [channels, setChannels] = useState<RevenueChannel[]>([]);

  const [accountForm, setAccountForm] =
    useState<FinancialAccountRequest>(initialAccount);
  const [categoryForm, setCategoryForm] =
    useState<FinancialCategoryRequest>(initialCategory);
  const [channelForm, setChannelForm] =
    useState<RevenueChannelRequest>(initialChannel);

  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [editingChannelId, setEditingChannelId] = useState<number | null>(null);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const setupCards = useMemo(
    () => [
      {
        title: "Hesaplar",
        value: `${accounts.length}`,
        hint: "Kasa, banka ve POS hesapları",
        tab: "accounts" as SettingsTab,
      },
      {
        title: "Kategoriler",
        value: `${categories.length}`,
        hint: "Gelir ve gider başlıkları",
        tab: "categories" as SettingsTab,
      },
      {
        title: "Gelir Kanalları",
        value: `${channels.length}`,
        hint: "Direkt satış, platform, otopark",
        tab: "channels" as SettingsTab,
      },
    ],
    [accounts.length, categories.length, channels.length]
  );

  const operationalLinks = [
    {
      to: "/company-expenses",
      title: "Genel Giderler",
      hint: "Şirket ana gider kalemlerini yönet",
    },
    {
      to: "/staff",
      title: "Personel",
      hint: "Sabit ve ek personel akışını yönet",
    },
    {
      to: "/staff/inventory",
      title: "Stok ve Fire",
      hint: "Tüketim, fire ve ürün hareketleri",
    },
    {
      to: "/contacts",
      title: "Cari Kartlar",
      hint: "Müşteri ve tedarikçi bakiyeleri",
    },
  ];

  const parentCategoryOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      categories
        .filter((item) => item.id !== editingCategoryId)
        .map((item) => ({
          value: item.id,
          label: item.name,
          description: `${typeLabel(item.categoryType)} • ${scopeLabel(item.scope)}`,
        })),
    [categories, editingCategoryId]
  );

  const accountTotalBalance = useMemo(
    () => accounts.reduce((sum, row) => sum + Number(row.currentBalance || 0), 0),
    [accounts]
  );

  const load = async () => {
    const [accountRes, categoryRes, channelRes] = await Promise.all([
      financeApi.accounts(),
      financeApi.categories(),
      financeApi.revenueChannels(),
    ]);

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
        isDefault: Boolean(accountForm.isDefault),
      };

      if (editingAccountId) {
        await financeApi.updateAccount(editingAccountId, payload);
      } else {
        await financeApi.createAccount(payload);
      }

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
        description: categoryForm.description || null,
      };

      if (editingCategoryId) {
        await financeApi.updateCategory(editingCategoryId, payload);
      } else {
        await financeApi.createCategory(payload);
      }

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
      const payload = {
        ...channelForm,
        sortOrder: Number(channelForm.sortOrder || 0),
      };

      if (editingChannelId) {
        await financeApi.updateRevenueChannel(editingChannelId, payload);
      } else {
        await financeApi.createRevenueChannel(payload);
      }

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
      isDefault: row.isDefault,
    });
    setActiveTab("accounts");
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
      description: row.description || "",
    });
    setActiveTab("categories");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const editChannel = (row: RevenueChannel) => {
    setEditingChannelId(row.id);
    setChannelForm({
      name: row.name,
      channelType: row.channelType,
      sortOrder: row.sortOrder,
    });
    setActiveTab("channels");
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
    <div className="space-y-6">
      <section className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              Ayarlar
            </p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">
              Sistem Tanımları
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Kasa hesapları, finans kategorileri ve gelir kanallarını buradan yönetin.
              Operasyonel işlemler kendi ekranlarında yapılır.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/reports"
              className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
            >
              Raporlara Git
            </Link>
            <Link
              to="/finance"
              className="rounded-2xl bg-slate-950 px-4 py-2 text-sm font-black text-white"
            >
              Kasa / Finans
            </Link>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
            {error}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {settingsTabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setActiveTab(tab.value)}
            className={
              activeTab === tab.value
                ? "rounded-3xl bg-slate-950 p-4 text-left text-white shadow-sm"
                : "rounded-3xl bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:bg-stone-50 hover:shadow-md"
            }
          >
            <div className="font-black">{tab.title}</div>
            <div
              className={
                activeTab === tab.value
                  ? "mt-1 text-xs font-bold text-slate-300"
                  : "mt-1 text-xs font-bold text-slate-500"
              }
            >
              {tab.hint}
            </div>
          </button>
        ))}
      </section>

      {activeTab === "overview" && (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-950">Ayar Merkezi</h2>
                <p className="text-sm text-slate-500">
                  Bu ekranda sadece sistem tanımları bulunur. Günlük işlemler ilgili
                  operasyon ekranlarında yapılır.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {setupCards.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => setActiveTab(card.tab)}
                  className="rounded-3xl border border-stone-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="text-sm font-bold text-slate-500">{card.title}</div>
                  <div className="mt-2 text-2xl font-black text-slate-950">
                    {card.value}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{card.hint}</div>
                </button>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {operationalLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="rounded-3xl border border-stone-200 bg-stone-50 p-4 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md"
                >
                  <div className="font-black text-slate-950">{item.title}</div>
                  <div className="mt-1 text-sm text-slate-500">{item.hint}</div>
                </Link>
              ))}
            </div>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5">
              <h2 className="text-xl font-black text-slate-950">
                Önerilen Kategori Omurgası
              </h2>
              <p className="text-sm text-slate-500">
                İlk kurulumda finans kategorileri oluşturulurken bu yapı baz alınabilir.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {recommendedCategoryBlueprint.map((item) => (
                <div
                  key={item.title}
                  className="rounded-3xl border border-stone-200 bg-stone-50 p-4"
                >
                  <div className="font-black text-slate-950">{item.title}</div>
                  <div className="mt-1 text-sm text-slate-500">{item.hint}</div>
                  <div className="mt-3 text-xs font-black uppercase tracking-[0.16em] text-orange-600">
                    {scopeLabel(item.scope)}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === "accounts" && (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-950">
                  {editingAccountId ? "Hesabı Düzenle" : "Hesap Ekle"}
                </h2>
                <p className="text-sm text-slate-500">
                  Kasa, banka ve POS hesaplarını buradan yönetin.
                </p>
              </div>

              {editingAccountId && (
                <button
                  type="button"
                  className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                  onClick={() => {
                    setEditingAccountId(null);
                    setAccountForm(initialAccount);
                  }}
                >
                  Vazgeç
                </button>
              )}
            </div>

            <form onSubmit={saveAccount} className="grid grid-cols-1 gap-4 xl:grid-cols-4">
              <Field label="Ad">
                <input
                  className="input"
                  value={accountForm.name}
                  onChange={(e) =>
                    setAccountForm({ ...accountForm, name: e.target.value })
                  }
                  required
                />
              </Field>

              <SelectBox
                label="Tip"
                value={accountForm.accountType}
                options={accountTypes}
                onChange={(value) =>
                  setAccountForm({ ...accountForm, accountType: value })
                }
              />

              <Field label="Açılış Bakiyesi">
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={accountForm.openingBalance}
                  onChange={(e) =>
                    setAccountForm({
                      ...accountForm,
                      openingBalance: Number(e.target.value),
                    })
                  }
                />
              </Field>

              <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(accountForm.isDefault)}
                  onChange={(e) =>
                    setAccountForm({
                      ...accountForm,
                      isDefault: e.target.checked,
                    })
                  }
                />
                Varsayılan hesap
              </label>

              <button
                disabled={loading}
                className="rounded-2xl bg-slate-950 px-4 py-3 text-sm font-black text-white disabled:opacity-50 xl:col-span-4"
              >
                {editingAccountId ? "Hesabı Kaydet" : "Hesap Ekle"}
              </button>
            </form>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-950">Hesaplar</h2>
                <p className="text-sm text-slate-500">
                  Toplam güncel bakiye:{" "}
                  <span className="font-black text-slate-950">
                    {formatMoney(accountTotalBalance)}
                  </span>
                </p>
              </div>
            </div>

            {accounts.length === 0 ? (
              <EmptyState text="Hesap bulunamadı." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                      <th className="py-3">Ad</th>
                      <th className="py-3">Tip</th>
                      <th className="py-3">Açılış</th>
                      <th className="py-3">Güncel Bakiye</th>
                      <th className="py-3">İşlem</th>
                    </tr>
                  </thead>

                  <tbody>
                    {accounts.map((row) => (
                      <tr key={row.id} className="border-b border-stone-100">
                        <td className="py-3">
                          <div className="font-black text-slate-950">{row.name}</div>
                          <div className="text-xs text-slate-500">
                            {row.isDefault ? "Varsayılan" : "-"}
                          </div>
                        </td>
                        <td className="py-3 font-bold text-slate-700">
                          {accountLabel(row.accountType)}
                        </td>
                        <td className="py-3 font-bold text-slate-700">
                          {formatMoney(row.openingBalance)}
                        </td>
                        <td className="py-3 font-black text-slate-950">
                          {formatMoney(row.currentBalance)}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="rounded-2xl border border-stone-200 px-3 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                              onClick={() => editAccount(row)}
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-black text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                              disabled={row.isDefault}
                              onClick={() => deleteAccount(row)}
                            >
                              Sil
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "categories" && (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-950">
                  {editingCategoryId ? "Kategoriyi Düzenle" : "Kategori Ekle"}
                </h2>
                <p className="text-sm text-slate-500">
                  Gelir ve gider hareketlerinin raporlarda doğru gruplanması için kategori
                  oluşturun.
                </p>
              </div>

              {editingCategoryId && (
                <button
                  type="button"
                  className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                  onClick={() => {
                    setEditingCategoryId(null);
                    setCategoryForm(initialCategory);
                  }}
                >
                  Vazgeç
                </button>
              )}
            </div>

            <form onSubmit={saveCategory} className="grid grid-cols-1 gap-4 xl:grid-cols-4">
              <Field label="Ad">
                <input
                  className="input"
                  value={categoryForm.name}
                  onChange={(e) =>
                    setCategoryForm({ ...categoryForm, name: e.target.value })
                  }
                  required
                />
              </Field>

              <SelectBox
                label="Tip"
                value={categoryForm.categoryType}
                options={categoryTypes}
                onChange={(value) =>
                  setCategoryForm({ ...categoryForm, categoryType: value })
                }
              />

              <SelectBox
                label="Kapsam"
                value={categoryForm.scope}
                options={scopes}
                onChange={(value) =>
                  setCategoryForm({ ...categoryForm, scope: value })
                }
              />

              <SelectBox
                label="Operasyon Grubu"
                value={categoryForm.operationGroup}
                options={operationGroups}
                onChange={(value) =>
                  setCategoryForm({ ...categoryForm, operationGroup: value })
                }
              />

              <SelectBox
                label="Üst Kategori"
                value={categoryForm.parentId ?? ""}
                options={parentCategoryOptions}
                placeholder="Yok"
                onChange={(value) =>
                  setCategoryForm({ ...categoryForm, parentId: Number(value) || null })
                }
              />

              <label className="block xl:col-span-3">
                <span className="field-label">Açıklama</span>
                <input
                  className="input"
                  value={categoryForm.description ?? ""}
                  onChange={(e) =>
                    setCategoryForm({
                      ...categoryForm,
                      description: e.target.value,
                    })
                  }
                />
              </label>

              <button
                disabled={loading}
                className="rounded-2xl bg-slate-950 px-4 py-3 text-sm font-black text-white disabled:opacity-50 xl:col-span-4"
              >
                {editingCategoryId ? "Kategoriyi Kaydet" : "Kategori Ekle"}
              </button>
            </form>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5">
              <h2 className="text-xl font-black text-slate-950">Kategoriler</h2>
              <p className="text-sm text-slate-500">
                Gelir, gider, operasyon grubu ve kapsam bilgileri.
              </p>
            </div>

            {categories.length === 0 ? (
              <EmptyState text="Kategori bulunamadı." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                      <th className="py-3">Ad</th>
                      <th className="py-3">Tip</th>
                      <th className="py-3">Kapsam</th>
                      <th className="py-3">Grup</th>
                      <th className="py-3">İşlem</th>
                    </tr>
                  </thead>

                  <tbody>
                    {categories.map((row) => (
                      <tr key={row.id} className="border-b border-stone-100">
                        <td className="py-3">
                          <div className="font-black text-slate-950">{row.name}</div>
                          <div className="text-xs text-slate-500">
                            {row.isDefault ? "Varsayılan" : row.description || "-"}
                          </div>
                        </td>
                        <td className="py-3 font-bold text-slate-700">
                          {typeLabel(row.categoryType)}
                        </td>
                        <td className="py-3 font-bold text-slate-700">
                          {scopeLabel(row.scope)}
                        </td>
                        <td className="py-3 font-bold text-slate-700">
                          {operationGroupLabel(row.operationGroup)}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="rounded-2xl border border-stone-200 px-3 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                              onClick={() => editCategory(row)}
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-black text-red-700"
                              onClick={() => deleteCategory(row)}
                            >
                              Sil
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "channels" && (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-950">
                  {editingChannelId ? "Kanalı Düzenle" : "Gelir Kanalı Ekle"}
                </h2>
                <p className="text-sm text-slate-500">
                  Bilet platformu, direkt satış, otopark, servis ve diğer gelir
                  kırılımlarını tanımlayın.
                </p>
              </div>

              {editingChannelId && (
                <button
                  type="button"
                  className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                  onClick={() => {
                    setEditingChannelId(null);
                    setChannelForm(initialChannel);
                  }}
                >
                  Vazgeç
                </button>
              )}
            </div>

            <form onSubmit={saveChannel} className="grid grid-cols-1 gap-4 xl:grid-cols-4">
              <Field label="Ad">
                <input
                  className="input"
                  value={channelForm.name}
                  onChange={(e) =>
                    setChannelForm({ ...channelForm, name: e.target.value })
                  }
                  required
                />
              </Field>

              <SelectBox
                label="Tip"
                value={channelForm.channelType}
                options={channelTypes}
                onChange={(value) =>
                  setChannelForm({ ...channelForm, channelType: value })
                }
              />

              <Field label="Sıra">
                <input
                  className="input"
                  type="number"
                  value={channelForm.sortOrder ?? 0}
                  onChange={(e) =>
                    setChannelForm({
                      ...channelForm,
                      sortOrder: Number(e.target.value),
                    })
                  }
                />
              </Field>

              <button
                disabled={loading}
                className="rounded-2xl bg-slate-950 px-4 py-3 text-sm font-black text-white disabled:opacity-50 xl:col-span-4"
              >
                {editingChannelId ? "Kanalı Kaydet" : "Kanal Ekle"}
              </button>
            </form>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5">
              <h2 className="text-xl font-black text-slate-950">Gelir Kanalları</h2>
              <p className="text-sm text-slate-500">
                Gün sonu ve raporlarda gelirlerin hangi kanaldan geldiğini gösterir.
              </p>
            </div>

            {channels.length === 0 ? (
              <EmptyState text="Gelir kanalı bulunamadı." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                      <th className="py-3">Ad</th>
                      <th className="py-3">Tip</th>
                      <th className="py-3">Sıra</th>
                      <th className="py-3">İşlem</th>
                    </tr>
                  </thead>

                  <tbody>
                    {channels.map((row) => (
                      <tr key={row.id} className="border-b border-stone-100">
                        <td className="py-3">
                          <div className="font-black text-slate-950">{row.name}</div>
                          <div className="text-xs text-slate-500">
                            {row.isDefault ? "Varsayılan" : "-"}
                          </div>
                        </td>
                        <td className="py-3 font-bold text-slate-700">
                          {channelLabel(row.channelType)}
                        </td>
                        <td className="py-3 font-bold text-slate-700">
                          {row.sortOrder}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="rounded-2xl border border-stone-200 px-3 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                              onClick={() => editChannel(row)}
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-black text-red-700"
                              onClick={() => deleteChannel(row)}
                            >
                              Sil
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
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
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 p-8 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}