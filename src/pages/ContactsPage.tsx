import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { contactApi } from "../api/contactApi";
import { financeApi } from "../api/financeApi";
import { SelectBox, type SelectBoxOption } from "../components/ui/SelectBox";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type {
  Contact,
  ContactMovement,
  ContactMovementType,
  ContactRequest,
  ContactType,
} from "../types/contact";
import type {
  FinanceDocument,
  FinanceDocumentStatus,
  FinanceDocumentType,
  FinancialAccount,
  FinancialCategory,
  PaymentMethod,
} from "../types/finance";
import { formatMoney } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);

type DetailTab = "OPEN" | "CLOSED" | "HISTORY" | "INFO";
type ActionMode = "RECEIVABLE" | "PAYABLE" | "COLLECTION" | "PAYMENT";

type DocumentDraft = {
  movementDate: string;
  dueDate: string;
  categoryId: number | null;
  amount: number;
  description: string;
};

type SettlementDraft = {
  movementDate: string;
  documentId: number | null;
  amount: number;
  accountId: number | null;
  paymentMethodId: number | null;
  description: string;
};

const contactTypeOptions: SelectBoxOption<ContactType>[] = [
  { value: "CUSTOMER", label: "Müşteri" },
  { value: "SUPPLIER", label: "Tedarikçi" },
  { value: "ARTIST", label: "Sanatçı" },
  { value: "EMPLOYEE", label: "Personel" },
  { value: "OTHER", label: "Diğer" },
];

const actionOptions: Array<{ value: ActionMode; label: string; hint: string }> = [
  { value: "RECEIVABLE", label: "Alacak Oluştur", hint: "Tahsil edilecek gelir belgesi aç" },
  { value: "PAYABLE", label: "Borç Oluştur", hint: "Ödenecek gider belgesi aç" },
  { value: "COLLECTION", label: "Tahsilat Al", hint: "Açık alacak belgesini kapat" },
  { value: "PAYMENT", label: "Ödeme Yap", hint: "Açık borç belgesini kapat" },
];

const detailTabs: Array<{ value: DetailTab; label: string }> = [
  { value: "OPEN", label: "Açık Belgeler" },
  { value: "CLOSED", label: "Kapanan Belgeler" },
  { value: "HISTORY", label: "Hareket Geçmişi" },
  { value: "INFO", label: "Cari Bilgileri" },
];

const initialContactForm: ContactRequest = {
  name: "",
  contactType: "CUSTOMER",
  openingBalance: 0,
  phone: "",
  email: "",
  taxNumber: "",
  notes: "",
};

const createInitialDocumentDraft = (): DocumentDraft => ({
  movementDate: today(),
  dueDate: "",
  categoryId: null,
  amount: 0,
  description: "",
});

const createInitialSettlementDraft = (): SettlementDraft => ({
  movementDate: today(),
  documentId: null,
  amount: 0,
  accountId: null,
  paymentMethodId: null,
  description: "",
});

export function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [documents, setDocuments] = useState<FinanceDocument[]>([]);
  const [movements, setMovements] = useState<ContactMovement[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);

  const [contactForm, setContactForm] = useState<ContactRequest>(initialContactForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showContactForm, setShowContactForm] = useState(false);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ContactType | "ALL">("ALL");

  const [activeTab, setActiveTab] = useState<DetailTab>("OPEN");
  const [activeAction, setActiveAction] = useState<ActionMode>("RECEIVABLE");

  const [receivableForm, setReceivableForm] = useState<DocumentDraft>(createInitialDocumentDraft());
  const [payableForm, setPayableForm] = useState<DocumentDraft>(createInitialDocumentDraft());
  const [collectionForm, setCollectionForm] = useState<SettlementDraft>(createInitialSettlementDraft());
  const [paymentForm, setPaymentForm] = useState<SettlementDraft>(createInitialSettlementDraft());

  const [pageError, setPageError] = useState("");
  const [savingContact, setSavingContact] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
  const [loadingPage, setLoadingPage] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [deletingMovementId, setDeletingMovementId] = useState<number | null>(null);

  const selected = useMemo(
    () => contacts.find((contact) => contact.id === selectedId) ?? null,
    [contacts, selectedId]
  );

  const filteredContacts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("tr-TR");

    return contacts.filter((contact) => {
      if (typeFilter !== "ALL" && contact.contactType !== typeFilter) return false;
      if (!normalizedSearch) return true;

      const haystack = [contact.name, contact.phone, contact.email, contact.taxNumber, contact.notes]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR");

      return haystack.includes(normalizedSearch);
    });
  }, [contacts, search, typeFilter]);

  const incomeCategories = useMemo(
    () => categories.filter((category) => category.categoryType === "INCOME" && category.scope !== "EVENT"),
    [categories]
  );

  const expenseCategories = useMemo(
    () => categories.filter((category) => category.categoryType === "EXPENSE" && category.scope !== "EVENT"),
    [categories]
  );

  const defaultAccountId = accounts[0]?.id ?? null;
  const defaultPaymentMethodId =
    paymentMethods.find((item) => item.methodType === "CASH")?.id ?? paymentMethods[0]?.id ?? null;

  const openDocuments = useMemo(
    () => documents.filter((document) => isOpenDocument(document.status)),
    [documents]
  );

  const closedDocuments = useMemo(
    () => documents.filter((document) => document.status === "SETTLED" || document.status === "VOIDED"),
    [documents]
  );

  const openIncomeDocuments = useMemo(
    () => openDocuments.filter((document) => document.documentType === "INCOME"),
    [openDocuments]
  );

  const openExpenseDocuments = useMemo(
    () => openDocuments.filter((document) => document.documentType === "EXPENSE"),
    [openDocuments]
  );

  const accountOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      accounts.map((account) => ({
        value: account.id,
        label: account.name,
        description: `Güncel bakiye: ${formatMoney(account.currentBalance)}`,
      })),
    [accounts]
  );

  const paymentMethodOptions = useMemo<SelectBoxOption<number>[]>(
    () => paymentMethods.map((method) => ({ value: method.id, label: method.name })),
    [paymentMethods]
  );

  const incomeCategoryOptions = useMemo<SelectBoxOption<number>[]>(
    () => incomeCategories.map((category) => ({ value: category.id, label: category.name })),
    [incomeCategories]
  );

  const expenseCategoryOptions = useMemo<SelectBoxOption<number>[]>(
    () => expenseCategories.map((category) => ({ value: category.id, label: category.name })),
    [expenseCategories]
  );

  const collectionDocumentOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      openIncomeDocuments.map((document) => ({
        value: document.id,
        label: `${formatMoney(document.remainingAmount)} kalan`,
        description: `Tarih: ${formatDateLabel(document.issueDate)}${
          document.dueDate ? ` • Vade: ${formatDateLabel(document.dueDate)}` : ""
        }`,
        badge: documentStatusLabel(document.status),
      })),
    [openIncomeDocuments]
  );

  const paymentDocumentOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      openExpenseDocuments.map((document) => ({
        value: document.id,
        label: `${formatMoney(document.remainingAmount)} kalan`,
        description: `Tarih: ${formatDateLabel(document.issueDate)}${
          document.dueDate ? ` • Vade: ${formatDateLabel(document.dueDate)}` : ""
        }`,
        badge: documentStatusLabel(document.status),
      })),
    [openExpenseDocuments]
  );

  const totalReceivables = useMemo(
    () => contacts.reduce((sum, contact) => sum + Number(contact.openReceivableAmount ?? 0), 0),
    [contacts]
  );

  const totalPayables = useMemo(
    () => contacts.reduce((sum, contact) => sum + Number(contact.openPayableAmount ?? 0), 0),
    [contacts]
  );

  const netTotal = totalReceivables - totalPayables;

  const customerCount = useMemo(
    () => contacts.filter((contact) => contact.contactType === "CUSTOMER").length,
    [contacts]
  );

  const supplierCount = useMemo(
    () => contacts.filter((contact) => contact.contactType === "SUPPLIER" || contact.contactType === "ARTIST").length,
    [contacts]
  );

  const selectedOpenReceivable = Number(selected?.openReceivableAmount ?? 0);
  const selectedOpenPayable = Number(selected?.openPayableAmount ?? 0);
  const selectedNet = selectedOpenReceivable - selectedOpenPayable;

  const loadContactDetails = async (contactId: number) => {
    setLoadingDetails(true);

    try {
      const [documentRes, movementRes] = await Promise.all([
        contactApi.documents(contactId),
        contactApi.movements(contactId),
      ]);

      setDocuments((documentRes.data as ApiResponse<FinanceDocument[]>).data);
      setMovements((movementRes.data as ApiResponse<ContactMovement[]>).data);
    } finally {
      setLoadingDetails(false);
    }
  };

  const loadBaseData = async (preferredContactId?: number | null) => {
    setLoadingPage(true);

    try {
      const [contactRes, accountRes, paymentRes, categoryRes] = await Promise.all([
        contactApi.list(),
        financeApi.accounts(),
        financeApi.paymentMethods(),
        financeApi.categories(),
      ]);

      const contactRows = (contactRes.data as ApiResponse<Contact[]>).data ?? [];
      const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data ?? [];
      const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data ?? [];
      const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data ?? [];

      setContacts(contactRows);
      setAccounts(accountRows);
      setPaymentMethods(paymentRows);
      setCategories(categoryRows);

      setCollectionForm((prev) => ({
        ...prev,
        accountId: prev.accountId ?? accountRows[0]?.id ?? null,
        paymentMethodId:
          prev.paymentMethodId ??
          paymentRows.find((item) => item.methodType === "CASH")?.id ??
          paymentRows[0]?.id ??
          null,
      }));

      setPaymentForm((prev) => ({
        ...prev,
        accountId: prev.accountId ?? accountRows[0]?.id ?? null,
        paymentMethodId:
          prev.paymentMethodId ??
          paymentRows.find((item) => item.methodType === "CASH")?.id ??
          paymentRows[0]?.id ??
          null,
      }));

      setReceivableForm((prev) => ({
        ...prev,
        categoryId:
          prev.categoryId ??
          categoryRows.find((item) => item.categoryType === "INCOME" && item.scope !== "EVENT")?.id ??
          null,
      }));

      setPayableForm((prev) => ({
        ...prev,
        categoryId:
          prev.categoryId ??
          categoryRows.find((item) => item.categoryType === "EXPENSE" && item.scope !== "EVENT")?.id ??
          null,
      }));

      const nextSelectedId =
        preferredContactId && contactRows.some((contact) => contact.id === preferredContactId)
          ? preferredContactId
          : selectedId && contactRows.some((contact) => contact.id === selectedId)
            ? selectedId
            : contactRows[0]?.id ?? null;

      setSelectedId(nextSelectedId);

      if (nextSelectedId) {
        await loadContactDetails(nextSelectedId);
      } else {
        setDocuments([]);
        setMovements([]);
      }
    } finally {
      setLoadingPage(false);
    }
  };

  useEffect(() => {
    loadBaseData().catch((error) => setPageError(resolveApiError(error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshAll = async (preferredContactId?: number | null) => {
    setPageError("");

    await loadBaseData(preferredContactId ?? selectedId).catch((error) => {
      setPageError(resolveApiError(error));
    });
  };

  const selectContact = async (contactId: number) => {
    setSelectedId(contactId);
    setPageError("");

    try {
      await loadContactDetails(contactId);
    } catch (error) {
      setPageError(resolveApiError(error));
    }
  };

  const openNewContactForm = () => {
    setEditingId(null);
    setContactForm(initialContactForm);
    setShowContactForm(true);
    setActiveTab("INFO");
  };

  const closeContactForm = () => {
    setEditingId(null);
    setContactForm(initialContactForm);
    setShowContactForm(false);
  };

  const saveContact = async (event: FormEvent) => {
    event.preventDefault();
    setSavingContact(true);
    setPageError("");

    try {
      const payload: ContactRequest = {
        ...contactForm,
        openingBalance: Number(contactForm.openingBalance || 0),
        phone: blankToNull(contactForm.phone),
        email: blankToNull(contactForm.email),
        taxNumber: blankToNull(contactForm.taxNumber),
        notes: blankToNull(contactForm.notes),
      };

      if (editingId) {
        await contactApi.update(editingId, payload);
      } else {
        await contactApi.create(payload);
      }

      const preferredId = editingId ?? selectedId;

      setEditingId(null);
      setContactForm(initialContactForm);
      setShowContactForm(false);

      await refreshAll(preferredId);
    } catch (error) {
      setPageError(resolveApiError(error));
    } finally {
      setSavingContact(false);
    }
  };

  const submitReceivable = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || savingAction) return;

    if (receivableForm.categoryId == null) {
      setPageError("Alacak için kategori seçin.");
      return;
    }

    setSavingAction(true);
    setPageError("");

    try {
      await contactApi.createMovement(selected.id, {
        movementDate: receivableForm.movementDate,
        movementType: "RECEIVABLE",
        amount: Number(receivableForm.amount || 0),
        categoryId: receivableForm.categoryId,
        dueDate: blankToNull(receivableForm.dueDate),
        description: blankToNull(receivableForm.description),
      });

      setReceivableForm({
        ...createInitialDocumentDraft(),
        categoryId: incomeCategories[0]?.id ?? null,
      });

      setActiveTab("OPEN");
      await refreshAll(selected.id);
    } catch (error) {
      setPageError(resolveApiError(error));
    } finally {
      setSavingAction(false);
    }
  };

  const submitPayable = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || savingAction) return;

    if (payableForm.categoryId == null) {
      setPageError("Borç için kategori seçin.");
      return;
    }

    setSavingAction(true);
    setPageError("");

    try {
      await contactApi.createMovement(selected.id, {
        movementDate: payableForm.movementDate,
        movementType: "PAYABLE",
        amount: Number(payableForm.amount || 0),
        categoryId: payableForm.categoryId,
        dueDate: blankToNull(payableForm.dueDate),
        description: blankToNull(payableForm.description),
      });

      setPayableForm({
        ...createInitialDocumentDraft(),
        categoryId: expenseCategories[0]?.id ?? null,
      });

      setActiveTab("OPEN");
      await refreshAll(selected.id);
    } catch (error) {
      setPageError(resolveApiError(error));
    } finally {
      setSavingAction(false);
    }
  };

  const submitCollection = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || savingAction) return;

    const document = openIncomeDocuments.find((item) => item.id === collectionForm.documentId);

    if (!document) {
      setPageError("Tahsilat için açık bir alacak belgesi seçin.");
      return;
    }

    if (Number(collectionForm.amount || 0) > Number(document.remainingAmount || 0)) {
      setPageError("Tahsilat tutarı kalan belge tutarını aşamaz.");
      return;
    }

    if (collectionForm.accountId == null) {
      setPageError("Tahsilat için hesap seçin.");
      return;
    }

    setSavingAction(true);
    setPageError("");

    try {
      await contactApi.createMovement(selected.id, {
        movementDate: collectionForm.movementDate,
        movementType: "COLLECTION",
        amount: Number(collectionForm.amount || 0),
        documentId: document.id,
        accountId: collectionForm.accountId,
        paymentMethodId: collectionForm.paymentMethodId ?? null,
        description: blankToNull(collectionForm.description),
      });

      setCollectionForm({
        ...createInitialSettlementDraft(),
        accountId: defaultAccountId,
        paymentMethodId: defaultPaymentMethodId,
      });

      setActiveTab("OPEN");
      await refreshAll(selected.id);
    } catch (error) {
      setPageError(resolveApiError(error));
    } finally {
      setSavingAction(false);
    }
  };

  const submitPayment = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || savingAction) return;

    const document = openExpenseDocuments.find((item) => item.id === paymentForm.documentId);

    if (!document) {
      setPageError("Ödeme için açık bir borç belgesi seçin.");
      return;
    }

    if (Number(paymentForm.amount || 0) > Number(document.remainingAmount || 0)) {
      setPageError("Ödeme tutarı kalan belge tutarını aşamaz.");
      return;
    }

    if (paymentForm.accountId == null) {
      setPageError("Ödeme için hesap seçin.");
      return;
    }

    setSavingAction(true);
    setPageError("");

    try {
      await contactApi.createMovement(selected.id, {
        movementDate: paymentForm.movementDate,
        movementType: "PAYMENT",
        amount: Number(paymentForm.amount || 0),
        documentId: document.id,
        accountId: paymentForm.accountId,
        paymentMethodId: paymentForm.paymentMethodId ?? null,
        description: blankToNull(paymentForm.description),
      });

      setPaymentForm({
        ...createInitialSettlementDraft(),
        accountId: defaultAccountId,
        paymentMethodId: defaultPaymentMethodId,
      });

      setActiveTab("OPEN");
      await refreshAll(selected.id);
    } catch (error) {
      setPageError(resolveApiError(error));
    } finally {
      setSavingAction(false);
    }
  };

  const startEditContact = (contact: Contact) => {
    setEditingId(contact.id);
    setContactForm({
      name: contact.name,
      contactType: contact.contactType,
      openingBalance: contact.openingBalance,
      phone: contact.phone ?? "",
      email: contact.email ?? "",
      taxNumber: contact.taxNumber ?? "",
      notes: contact.notes ?? "",
    });
    setShowContactForm(true);
    setActiveTab("INFO");
  };

  const deleteContact = async (contact: Contact) => {
    if (!window.confirm(`${contact.name} silinsin mi?`)) return;

    setPageError("");

    try {
      await contactApi.delete(contact.id);

      if (selectedId === contact.id) {
        setSelectedId(null);
      }

      await refreshAll(selectedId === contact.id ? null : selectedId);
    } catch (error) {
      setPageError(resolveApiError(error));
    }
  };

  const deleteMovement = async (movement: ContactMovement) => {
    if (!selected || deletingMovementId || savingAction) return;

    const reason = window.prompt(`${movementTypeLabel(movement.movementType)} hareketini silme nedeni`);

    if (!reason) return;

    setDeletingMovementId(movement.id);
    setPageError("");

    try {
      await contactApi.deleteMovement(selected.id, movement.id, reason);
      await refreshAll(selected.id);
    } catch (error) {
      setPageError(resolveApiError(error));
    } finally {
      setDeletingMovementId(null);
    }
  };

  const openCollectionAction = (documentId?: number | null) => {
    const document = openIncomeDocuments.find((item) => item.id === documentId) ?? openIncomeDocuments[0] ?? null;

    setActiveAction("COLLECTION");
    setActiveTab("OPEN");
    setCollectionForm((prev) => ({
      ...prev,
      documentId: document?.id ?? null,
      amount: document?.remainingAmount ?? prev.amount,
      movementDate: today(),
    }));
  };

  const openPaymentAction = (documentId?: number | null) => {
    const document = openExpenseDocuments.find((item) => item.id === documentId) ?? openExpenseDocuments[0] ?? null;

    setActiveAction("PAYMENT");
    setActiveTab("OPEN");
    setPaymentForm((prev) => ({
      ...prev,
      documentId: document?.id ?? null,
      amount: document?.remainingAmount ?? prev.amount,
      movementDate: today(),
    }));
  };

  return (
    <div className="space-y-5">
      <section className="rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">Cari Hesaplar</p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Belge Bazlı Cari Takibi</h1>
            <p className="mt-1 max-w-3xl text-sm font-semibold text-slate-500">
              Alacak ve borçlar önce belge olarak açılır. Tahsilat veya ödeme yapıldığında kasa/banka hareketi oluşur.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => void refreshAll(selectedId)}>
              Yenile
            </button>
            <button type="button" className="btn-primary" onClick={openNewContactForm}>
              Yeni Cari
            </button>
          </div>
        </div>

        {pageError && <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{pageError}</p>}
      </section>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Toplam Cari" value={contacts.length} hint={`${customerCount} müşteri · ${supplierCount} tedarikçi/sanatçı`} />
        <Metric title="Açık Alacak" value={formatMoney(totalReceivables)} hint="Tahsil edilecek tutar" />
        <Metric title="Açık Borç" value={formatMoney(totalPayables)} hint="Ödenecek tutar" />
        <Metric title="Net Durum" value={formatMoney(netTotal)} tone={netTotal < 0 ? "bad" : "good"} hint="Alacak - borç" />
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[360px_1fr]">
        <aside className="rounded-[2rem] bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-black text-slate-950">Cari Listesi</h2>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                {loadingPage ? "Yükleniyor..." : `${filteredContacts.length} kayıt gösteriliyor`}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <input
              className="input-field"
              placeholder="Cari adı, telefon veya e-posta ara..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <div className="grid grid-cols-2 gap-2">
              <FilterButton active={typeFilter === "ALL"} onClick={() => setTypeFilter("ALL")}>Tümü</FilterButton>
              <FilterButton active={typeFilter === "CUSTOMER"} onClick={() => setTypeFilter("CUSTOMER")}>Müşteri</FilterButton>
              <FilterButton active={typeFilter === "SUPPLIER"} onClick={() => setTypeFilter("SUPPLIER")}>Tedarikçi</FilterButton>
              <FilterButton active={typeFilter === "EMPLOYEE"} onClick={() => setTypeFilter("EMPLOYEE")}>Personel</FilterButton>
            </div>
          </div>

          <div className="mt-4 max-h-[720px] space-y-3 overflow-y-auto pr-1">
            {contacts.length === 0 ? (
              <EmptyState text="Henüz cari kaydı yok." />
            ) : filteredContacts.length === 0 ? (
              <EmptyState text="Aramaya uygun cari bulunamadı." />
            ) : (
              filteredContacts.map((contact) => (
                <ContactListCard
                  key={contact.id}
                  contact={contact}
                  selected={selectedId === contact.id}
                  onSelect={() => void selectContact(contact.id)}
                />
              ))
            )}
          </div>
        </aside>

        <main className="space-y-5">
          {showContactForm && (
            <ContactFormCard
              editing={Boolean(editingId)}
              form={contactForm}
              saving={savingContact}
              onCancel={closeContactForm}
              onSubmit={saveContact}
              onChange={setContactForm}
            />
          )}

          {!selected ? (
            <section className="rounded-[2rem] bg-white p-8 text-center shadow-sm">
              <h2 className="text-2xl font-black text-slate-950">Cari seçin</h2>
              <p className="mt-2 text-sm font-semibold text-slate-500">
                Açık belgeleri, tahsilatları ve ödeme geçmişini görmek için soldan bir cari seçin.
              </p>
            </section>
          ) : (
            <>
              <section className="rounded-[2rem] bg-white p-6 shadow-sm">
                <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-2xl font-black text-slate-950">{selected.name}</h2>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">
                        {contactTypeLabel(selected.contactType)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-500">
                      {[selected.phone, selected.email].filter(Boolean).join(" / ") || "İletişim bilgisi yok"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => startEditContact(selected)}
                    >
                      Cariyi Düzenle
                    </button>
                    <button
                      type="button"
                      className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-black text-red-700 hover:bg-red-100"
                      onClick={() => void deleteContact(selected)}
                    >
                      Sil
                    </button>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-3">
                  <InfoCard title="Açık Alacak" value={formatMoney(selectedOpenReceivable)} hint="Tahsil edilecek" />
                  <InfoCard title="Açık Borç" value={formatMoney(selectedOpenPayable)} hint="Ödenecek" />
                  <InfoCard title="Net Bakiye" value={formatMoney(selectedNet)} hint={selectedNet >= 0 ? "Cari bize borçlu" : "Biz cariye borçluyuz"} />
                </div>
              </section>

              <section className="rounded-[2rem] bg-white p-6 shadow-sm">
                <SectionTitle
                  title="Hızlı İşlem"
                  description="Gelir/gider manuel kasa hareketi olarak değil, önce belge olarak açılır. Tahsilat/ödeme sırasında kasa veya banka hareketi oluşur."
                />

                <div className="mt-4 grid gap-2 md:grid-cols-4">
                  {actionOptions.map((action) => (
                    <button
                      key={action.value}
                      type="button"
                      onClick={() => setActiveAction(action.value)}
                      className={
                        activeAction === action.value
                          ? "rounded-3xl bg-slate-950 p-4 text-left text-white"
                          : "rounded-3xl border border-stone-200 bg-white p-4 text-left text-slate-700 transition hover:bg-stone-50"
                      }
                    >
                      <span className="block text-sm font-black">{action.label}</span>
                      <span className={activeAction === action.value ? "mt-1 block text-xs font-semibold text-slate-300" : "mt-1 block text-xs font-semibold text-slate-500"}>
                        {action.hint}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="mt-5 rounded-3xl border border-stone-200 bg-stone-50 p-5">
                  {activeAction === "RECEIVABLE" && (
                    <DocumentForm
                      type="INCOME"
                      form={receivableForm}
                      categories={incomeCategoryOptions}
                      saving={savingAction}
                      submitLabel="Alacak Belgesi Oluştur"
                      onSubmit={submitReceivable}
                      onChange={setReceivableForm}
                    />
                  )}

                  {activeAction === "PAYABLE" && (
                    <DocumentForm
                      type="EXPENSE"
                      form={payableForm}
                      categories={expenseCategoryOptions}
                      saving={savingAction}
                      submitLabel="Borç Belgesi Oluştur"
                      onSubmit={submitPayable}
                      onChange={setPayableForm}
                    />
                  )}

                  {activeAction === "COLLECTION" && (
                    <SettlementForm
                      title="Tahsilat Al"
                      emptyText="Tahsilat yapılacak açık alacak belgesi yok."
                      documentOptions={collectionDocumentOptions}
                      accountOptions={accountOptions}
                      paymentMethodOptions={paymentMethodOptions}
                      form={collectionForm}
                      saving={savingAction}
                      submitLabel="Tahsilatı Kaydet"
                      onSubmit={submitCollection}
                      onChange={(next) => {
                        const document = openIncomeDocuments.find((item) => item.id === next.documentId);
                        setCollectionForm({
                          ...next,
                          amount:
                            next.documentId !== collectionForm.documentId
                              ? document?.remainingAmount ?? next.amount
                              : next.amount,
                        });
                      }}
                    />
                  )}

                  {activeAction === "PAYMENT" && (
                    <SettlementForm
                      title="Ödeme Yap"
                      emptyText="Ödeme yapılacak açık borç belgesi yok."
                      documentOptions={paymentDocumentOptions}
                      accountOptions={accountOptions}
                      paymentMethodOptions={paymentMethodOptions}
                      form={paymentForm}
                      saving={savingAction}
                      submitLabel="Ödemeyi Kaydet"
                      onSubmit={submitPayment}
                      onChange={(next) => {
                        const document = openExpenseDocuments.find((item) => item.id === next.documentId);
                        setPaymentForm({
                          ...next,
                          amount:
                            next.documentId !== paymentForm.documentId
                              ? document?.remainingAmount ?? next.amount
                              : next.amount,
                        });
                      }}
                    />
                  )}
                </div>
              </section>

              <section className="rounded-[2rem] bg-white p-6 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <SectionTitle
                    title="Belgeler ve Hareketler"
                    description={loadingDetails ? "Detaylar yükleniyor..." : "Açık belgeler, kapanan belgeler ve geçmiş hareketler."}
                  />

                  <div className="flex flex-wrap gap-2">
                    {detailTabs.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setActiveTab(tab.value)}
                        className={
                          activeTab === tab.value
                            ? "rounded-2xl bg-slate-950 px-4 py-2 text-sm font-black text-white"
                            : "rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                        }
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-5">
                  {activeTab === "OPEN" && (
                    <DocumentList
                      documents={openDocuments}
                      emptyText="Açık belge yok."
                      onIncomeAction={openCollectionAction}
                      onExpenseAction={openPaymentAction}
                    />
                  )}

                  {activeTab === "CLOSED" && (
                    <DocumentList documents={closedDocuments} emptyText="Kapanan belge yok." />
                  )}

                  {activeTab === "HISTORY" && (
                    <div className="space-y-3">
                      {movements.length === 0 ? (
                        <EmptyState text="Hareket geçmişi yok." />
                      ) : (
                        movements.map((movement) => (
                          <MovementCard
                            key={movement.id}
                            movement={movement}
                            deleting={deletingMovementId === movement.id}
                            disabled={savingAction}
                            onDelete={() => void deleteMovement(movement)}
                          />
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === "INFO" && (
                    <ContactInfoCard contact={selected} />
                  )}
                </div>
              </section>
            </>
          )}
        </main>
      </section>
    </div>
  );
}

function ContactListCard({ contact, selected, onSelect }: { contact: Contact; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={[
        "w-full rounded-3xl border p-4 text-left transition",
        selected ? "border-slate-950 bg-slate-950 text-white shadow-lg" : "border-stone-200 bg-white hover:border-orange-200 hover:bg-stone-50",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-base font-black">{contact.name}</div>
          <div className={selected ? "mt-1 text-xs font-bold text-slate-300" : "mt-1 text-xs font-bold text-slate-500"}>
            {contactTypeLabel(contact.contactType)}
          </div>
        </div>
        <span className={selected ? "rounded-full bg-white/15 px-3 py-1 text-xs font-black text-white" : balanceBadgeClass(contact.currentBalance)}>
          {balanceHint(contact.currentBalance)}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <MiniStat label="Alacak" value={formatMoney(contact.openReceivableAmount)} dark={selected} />
        <MiniStat label="Borç" value={formatMoney(contact.openPayableAmount)} dark={selected} />
        <MiniStat label="Net" value={formatMoney(contact.currentBalance)} dark={selected} />
      </div>
    </button>
  );
}

function ContactFormCard({
  editing,
  form,
  saving,
  onCancel,
  onSubmit,
  onChange,
}: {
  editing: boolean;
  form: ContactRequest;
  saving: boolean;
  onCancel: () => void;
  onSubmit: (event: FormEvent) => void;
  onChange: (value: ContactRequest) => void;
}) {
  return (
    <section className="rounded-[2rem] bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <SectionTitle
          title={editing ? "Cariyi Düzenle" : "Yeni Cari"}
          description="Cari kartını oluşturun veya mevcut bilgileri güncelleyin."
        />
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Kapat
        </button>
      </div>

      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="block md:col-span-2">
          <span className="field-label">Cari adı</span>
          <input
            className="input-field"
            value={form.name}
            onChange={(event) => onChange({ ...form, name: event.target.value })}
            required
          />
        </label>

        <SelectBox
          label="Cari tipi"
          value={form.contactType ?? "CUSTOMER"}
          options={contactTypeOptions}
          onChange={(value) => onChange({ ...form, contactType: value })}
        />

        <Field label="Açılış bakiyesi">
          <input
            className="input-field"
            type="number"
            step="0.01"
            value={form.openingBalance ?? 0}
            onChange={(event) => onChange({ ...form, openingBalance: Number(event.target.value) })}
          />
        </Field>

        <Field label="Telefon">
          <input
            className="input-field"
            value={form.phone ?? ""}
            onChange={(event) => onChange({ ...form, phone: event.target.value })}
          />
        </Field>

        <Field label="E-posta">
          <input
            className="input-field"
            value={form.email ?? ""}
            onChange={(event) => onChange({ ...form, email: event.target.value })}
          />
        </Field>

        <Field label="Vergi no">
          <input
            className="input-field"
            value={form.taxNumber ?? ""}
            onChange={(event) => onChange({ ...form, taxNumber: event.target.value })}
          />
        </Field>

        <label className="block md:col-span-2">
          <span className="field-label">Not</span>
          <textarea
            className="input-field min-h-24"
            value={form.notes ?? ""}
            onChange={(event) => onChange({ ...form, notes: event.target.value })}
          />
        </label>

        <button className="btn-primary md:col-span-2" disabled={saving}>
          {saving ? "Kaydediliyor..." : editing ? "Cariyi Güncelle" : "Cari Oluştur"}
        </button>
      </form>
    </section>
  );
}

function DocumentForm({
  type,
  form,
  categories,
  saving,
  submitLabel,
  onSubmit,
  onChange,
}: {
  type: FinanceDocumentType;
  form: DocumentDraft;
  categories: SelectBoxOption<number>[];
  saving: boolean;
  submitLabel: string;
  onSubmit: (event: FormEvent) => void;
  onChange: (form: DocumentDraft) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="md:col-span-2">
        <h3 className="text-lg font-black text-slate-950">
          {type === "INCOME" ? "Alacak Belgesi" : "Borç Belgesi"}
        </h3>
        <p className="mt-1 text-sm font-semibold text-slate-500">
          {type === "INCOME"
            ? "Tahsil edilecek gelir kaydını belge olarak açın."
            : "Ödenecek gider kaydını belge olarak açın."}
        </p>
      </div>

      <Field label="Belge tarihi">
        <input
          className="input-field"
          type="date"
          value={form.movementDate}
          onChange={(event) => onChange({ ...form, movementDate: event.target.value })}
          required
        />
      </Field>

      <Field label="Vade tarihi">
        <input
          className="input-field"
          type="date"
          value={form.dueDate}
          onChange={(event) => onChange({ ...form, dueDate: event.target.value })}
        />
      </Field>

      <SelectBox
        label="Kategori"
        value={form.categoryId ?? ""}
        options={categories}
        placeholder="Kategori seçin"
        onChange={(value) => onChange({ ...form, categoryId: value })}
      />

      <Field label="Tutar">
        <input
          className="input-field"
          type="number"
          step="0.01"
          min="0.01"
          value={form.amount}
          onChange={(event) => onChange({ ...form, amount: Number(event.target.value) })}
          required
        />
      </Field>

      <label className="block md:col-span-2">
        <span className="field-label">Açıklama</span>
        <input
          className="input-field"
          value={form.description}
          onChange={(event) => onChange({ ...form, description: event.target.value })}
          placeholder={type === "INCOME" ? "Örn. Organizasyon alacağı" : "Örn. Sanatçı ödemesi"}
        />
      </label>

      <button className="btn-primary md:col-span-2" disabled={saving}>
        {saving ? "Kaydediliyor..." : submitLabel}
      </button>
    </form>
  );
}

function SettlementForm({
  title,
  emptyText,
  documentOptions,
  accountOptions,
  paymentMethodOptions,
  form,
  saving,
  submitLabel,
  onSubmit,
  onChange,
}: {
  title: string;
  emptyText: string;
  documentOptions: SelectBoxOption<number>[];
  accountOptions: SelectBoxOption<number>[];
  paymentMethodOptions: SelectBoxOption<number>[];
  form: SettlementDraft;
  saving: boolean;
  submitLabel: string;
  onSubmit: (event: FormEvent) => void;
  onChange: (form: SettlementDraft) => void;
}) {
  if (documentOptions.length === 0) {
    return <EmptyState text={emptyText} />;
  }

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <div className="md:col-span-2">
        <h3 className="text-lg font-black text-slate-950">{title}</h3>
        <p className="mt-1 text-sm font-semibold text-slate-500">
          Açık belge seçin. İşlem kaydedildiğinde kasa/banka hareketi otomatik oluşur.
        </p>
      </div>

      <label className="block md:col-span-2">
        <SelectBox
          label="Açık belge"
          value={form.documentId ?? ""}
          options={documentOptions}
          placeholder="Belge seçin"
          onChange={(value) => onChange({ ...form, documentId: value })}
        />
      </label>

      <Field label="Tarih">
        <input
          className="input-field"
          type="date"
          value={form.movementDate}
          onChange={(event) => onChange({ ...form, movementDate: event.target.value })}
          required
        />
      </Field>

      <Field label="Tutar">
        <input
          className="input-field"
          type="number"
          step="0.01"
          min="0.01"
          value={form.amount}
          onChange={(event) => onChange({ ...form, amount: Number(event.target.value) })}
          required
        />
      </Field>

      <SelectBox
        label="Hesap"
        value={form.accountId ?? ""}
        options={accountOptions}
        placeholder="Hesap seçin"
        onChange={(value) => onChange({ ...form, accountId: value })}
      />

      <SelectBox
        label="Ödeme yöntemi"
        value={form.paymentMethodId ?? ""}
        options={paymentMethodOptions}
        placeholder="Yöntem seçin"
        onChange={(value) => onChange({ ...form, paymentMethodId: value })}
      />

      <label className="block md:col-span-2">
        <span className="field-label">Not</span>
        <input
          className="input-field"
          value={form.description}
          onChange={(event) => onChange({ ...form, description: event.target.value })}
        />
      </label>

      <button className="btn-primary md:col-span-2" disabled={saving}>
        {saving ? "Kaydediliyor..." : submitLabel}
      </button>
    </form>
  );
}

function DocumentList({
  documents,
  emptyText,
  onIncomeAction,
  onExpenseAction,
}: {
  documents: FinanceDocument[];
  emptyText: string;
  onIncomeAction?: (documentId?: number | null) => void;
  onExpenseAction?: (documentId?: number | null) => void;
}) {
  if (documents.length === 0) return <EmptyState text={emptyText} />;

  return (
    <div className="space-y-3">
      {documents.map((document) => (
        <DocumentCard
          key={document.id}
          document={document}
          actionLabel={
            isOpenDocument(document.status)
              ? document.documentType === "INCOME"
                ? "Tahsilat Al"
                : "Ödeme Yap"
              : undefined
          }
          onAction={
            isOpenDocument(document.status)
              ? () =>
                  document.documentType === "INCOME"
                    ? onIncomeAction?.(document.id)
                    : onExpenseAction?.(document.id)
              : undefined
          }
        />
      ))}
    </div>
  );
}

function DocumentCard({
  document,
  actionLabel,
  onAction,
}: {
  document: FinanceDocument;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const isIncome = document.documentType === "INCOME";

  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={isIncome ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700" : "rounded-full bg-rose-100 px-3 py-1 text-xs font-black text-rose-700"}>
              {isIncome ? "Alacak Belgesi" : "Borç Belgesi"}
            </span>
            <span className={documentStatusClass(document.status)}>{documentStatusLabel(document.status)}</span>
          </div>
          <div className="mt-2 text-sm font-semibold text-slate-500">
            Tarih: {formatDateLabel(document.issueDate)}{document.dueDate ? ` · Vade: ${formatDateLabel(document.dueDate)}` : ""}
          </div>
          {document.description && <div className="mt-1 text-sm font-bold text-slate-700">{document.description}</div>}
        </div>

        <div className="text-left md:text-right">
          <div className="text-xl font-black text-slate-950">{formatMoney(document.remainingAmount)}</div>
          <div className="mt-1 text-xs font-bold text-slate-400">
            Toplam {formatMoney(document.totalAmount)} · Kapanan {formatMoney(document.settledAmount)}
          </div>
          {actionLabel && onAction && (
            <button type="button" className="mt-3 rounded-2xl bg-slate-950 px-4 py-2 text-sm font-black text-white" onClick={onAction}>
              {actionLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function MovementCard({
  movement,
  deleting,
  disabled,
  onDelete,
}: {
  movement: ContactMovement;
  deleting: boolean;
  disabled: boolean;
  onDelete: () => void;
}) {
  const isPositive = Number(movement.balanceDelta || 0) > 0;

  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={isPositive ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700" : "rounded-full bg-rose-100 px-3 py-1 text-xs font-black text-rose-700"}>
              {movementTypeLabel(movement.movementType)}
            </span>
            <span className="text-xs font-black text-slate-400">{formatDateLabel(movement.movementDate)}</span>
          </div>
          <div className="mt-2 text-sm font-semibold text-slate-600">
            {movement.description || "Açıklama yok"}
          </div>
          {movement.remainingDocumentAmount != null && (
            <div className="mt-1 text-xs font-bold text-slate-400">
              Belge kalan tutarı: {formatMoney(movement.remainingDocumentAmount)}
            </div>
          )}
        </div>

        <div className="text-left md:text-right">
          <div className="text-xl font-black text-slate-950">{formatMoney(movement.amount)}</div>
          <button
            type="button"
            disabled={disabled || deleting}
            onClick={onDelete}
            className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-xs font-black text-red-700 disabled:opacity-50"
          >
            {deleting ? "Siliniyor..." : "Sil"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ContactInfoCard({ contact }: { contact: Contact }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <ValueRow label="Cari adı" value={contact.name} />
      <ValueRow label="Cari tipi" value={contactTypeLabel(contact.contactType)} />
      <ValueRow label="Telefon" value={contact.phone || "Yok"} />
      <ValueRow label="E-posta" value={contact.email || "Yok"} />
      <ValueRow label="Vergi no" value={contact.taxNumber || "Yok"} />
      <ValueRow label="Açılış bakiyesi" value={formatMoney(contact.openingBalance)} />
      <div className="rounded-3xl border border-stone-200 bg-white p-4 md:col-span-2">
        <div className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Not</div>
        <div className="mt-2 text-sm font-bold text-slate-700">{contact.notes || "Not yok."}</div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function Metric({ title, value, hint, tone = "default" }: { title: string; value: ReactNode; hint?: string; tone?: "default" | "good" | "bad" }) {
  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">{title}</div>
      <div className={tone === "good" ? "mt-3 text-2xl font-black text-emerald-700" : tone === "bad" ? "mt-3 text-2xl font-black text-rose-700" : "mt-3 text-2xl font-black text-slate-950"}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}

function InfoCard({ title, value, hint }: { title: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="text-sm font-black text-slate-950">{title}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{value}</div>
      {hint && <div className="mt-1 text-sm font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}

function MiniStat({ label, value, dark = false }: { label: string; value: ReactNode; dark?: boolean }) {
  return (
    <div className={dark ? "rounded-2xl bg-white/10 p-2" : "rounded-2xl bg-stone-50 p-2"}>
      <div className={dark ? "text-[10px] font-black uppercase text-slate-300" : "text-[10px] font-black uppercase text-slate-400"}>{label}</div>
      <div className={dark ? "mt-1 truncate text-xs font-black text-white" : "mt-1 truncate text-xs font-black text-slate-800"}>{value}</div>
    </div>
  );
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={active ? "rounded-2xl bg-slate-950 px-3 py-2 text-xs font-black text-white" : "rounded-2xl bg-stone-100 px-3 py-2 text-xs font-black text-slate-700"}
    >
      {children}
    </button>
  );
}

function SectionTitle({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-xl font-black text-slate-950">{title}</h2>
      <p className="mt-1 text-sm font-semibold text-slate-500">{description}</p>
    </div>
  );
}

function ValueRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">{label}</div>
      <div className="mt-2 text-sm font-black text-slate-950">{value}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}

function balanceHint(amount?: number | null) {
  const numericAmount = Number(amount || 0);
  if (numericAmount > 0) return "Alacaklı";
  if (numericAmount < 0) return "Borçlu";
  return "Dengede";
}

function balanceBadgeClass(amount?: number | null) {
  const numericAmount = Number(amount || 0);
  if (numericAmount > 0) return "rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700";
  if (numericAmount < 0) return "rounded-full bg-rose-100 px-3 py-1 text-xs font-black text-rose-700";
  return "rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600";
}

function contactTypeLabel(value: ContactType) {
  const labels: Record<ContactType, string> = {
    CUSTOMER: "Müşteri",
    SUPPLIER: "Tedarikçi",
    ARTIST: "Sanatçı",
    EMPLOYEE: "Personel",
    OTHER: "Diğer",
  };

  return labels[value] ?? value;
}

function movementTypeLabel(value: ContactMovementType) {
  const labels: Record<ContactMovementType, string> = {
    RECEIVABLE: "Alacak Belgesi",
    COLLECTION: "Tahsilat",
    PAYABLE: "Borç Belgesi",
    PAYMENT: "Ödeme",
    ADJUSTMENT: "Düzeltme",
  };

  return labels[value] ?? value;
}

function documentStatusLabel(value?: FinanceDocumentStatus | null) {
  switch (value) {
    case "OPEN":
      return "Açık";
    case "PARTIALLY_SETTLED":
      return "Kısmi Kapandı";
    case "SETTLED":
      return "Kapandı";
    case "VOIDED":
      return "İptal";
    default:
      return "Bilinmiyor";
  }
}

function documentStatusClass(value?: FinanceDocumentStatus | null) {
  switch (value) {
    case "OPEN":
      return "rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-700";
    case "PARTIALLY_SETTLED":
      return "rounded-full bg-blue-100 px-3 py-1 text-xs font-black text-blue-700";
    case "SETTLED":
      return "rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700";
    case "VOIDED":
      return "rounded-full bg-red-100 px-3 py-1 text-xs font-black text-red-700";
    default:
      return "rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600";
  }
}

function isOpenDocument(status?: FinanceDocumentStatus | null) {
  return status === "OPEN" || status === "PARTIALLY_SETTLED";
}

function formatDateLabel(value?: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("tr-TR").format(new Date(value));
}

function blankToNull(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
