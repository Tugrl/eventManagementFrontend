export const formatMoney = (value?: number | null) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(value || 0));

export const statusLabel = (value?: string | null) => {
  const labels: Record<string, string> = {
    PLANNING: "Planlanıyor",
    ON_SALE: "Satışta",
    COMPLETED: "Tamamlandı",
    CANCELLED: "İptal edildi",
    PENDING: "Bekleniyor",
    PARTIALLY_PAID: "Kısmi ödendi",
    PAID: "Ödendi",
    REFUNDED: "İade edildi",
    ACTIVE: "Aktif",
    NO_SHOW: "Gelmedi",
    FIXED: "Sabit",
    PER_PERSON: "Kişi başı",
    PER_STAFF: "Personel başı",
    PER_UNIT: "Birim bazlı",
    MANUAL: "Manuel",
    BANK_TRANSFER: "Havale / EFT",
    CASH: "Nakit",
    CREDIT_CARD: "Kredi kartı",
    OTHER: "Diğer"
  };
  return value ? labels[value] ?? value : "-";
};

export const pillClass = (value?: string | null) => {
  switch (value) {
    case "PAID":
    case "COMPLETED":
    case "ON_SALE":
    case "ACTIVE":
      return "status-pill bg-emerald-100 text-emerald-800";
    case "PENDING":
    case "PLANNING":
    case "PARTIALLY_PAID":
      return "status-pill bg-amber-100 text-amber-800";
    case "CANCELLED":
    case "NO_SHOW":
      return "status-pill bg-red-100 text-red-800";
    default:
      return "status-pill bg-slate-100 text-slate-700";
  }
};

export const resolveCategoryRootName = (
  categoryId: number | null | undefined,
  categories: Array<{ id: number; parentId: number | null; name: string }>
) => {
  if (!categoryId) return "Tanimsiz";
  const categoryMap = new Map(categories.map((category) => [category.id, category]));
  let current = categoryMap.get(categoryId) ?? null;
  while (current?.parentId) {
    current = categoryMap.get(current.parentId) ?? current;
    if (current.parentId == null) break;
  }
  return current?.name ?? "Tanimsiz";
};
