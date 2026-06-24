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

type DetailTab = "OPEN" | "CLOSED" | "HISTORY";
type ActionMode = "RECEIVABLE" | "PAYABLE" | "COLLECTION" | "PAYMENT" | "ADJUSTMENT";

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

type AdjustmentDraft = {
  movementDate: string;
  amount: number;
  description: string;
};

const contactTypeOptions: SelectBoxOption<ContactType>[] = [
  { value: "CUSTOMER", label: "Müşteri" },
  { value: "SUPPLIER", label: "Tedarikçi" },
  { value: "ARTIST", label: "Sanatçı" },
  { value: "EMPLOYEE", label: "Personel" },
  { value: "OTHER", label: "Diğer" },
];

const actionOptions: Array<{
  value: ActionMode;
  label: string;
  hint: string;
}> = [
  { value: "RECEIVABLE", label: "Alacak Oluştur", hint: "Cariye yeni alacak belgesi aç" },
  { value: "PAYABLE", label: "Borç Oluştur", hint: "Cariye yeni borç belgesi aç" },
  { value: "COLLECTION", label: "Tahsilat Gir", hint: "Açık alacak belgesini tahsil et" },
  { value: "PAYMENT", label: "Ödeme Gir", hint: "Açık borç belgesine ödeme yap" },
  { value: "ADJUSTMENT", label: "Düzeltme", hint: "Belgesiz bakiye düzeltmesi" },
];

const detailTabs: Array<{
  value: DetailTab;
  label: string;
}> = [
  { value: "OPEN", label: "Açık Belgeler" },
  { value: "CLOSED", label: "Kapanmış Belgeler" },
  { value: "HISTORY", label: "Hareket Geçmişi" },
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

const createInitialAdjustmentDraft = (): AdjustmentDraft => ({
  movementDate: today(),
  amount: 0,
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

  const [activeTab, setActiveTab] = useState<DetailTab>("OPEN");
  const [activeAction, setActiveAction] = useState<ActionMode>("RECEIVABLE");

  const [receivableForm, setReceivableForm] = useState<DocumentDraft>(createInitialDocumentDraft());
  const [payableForm, setPayableForm] = useState<DocumentDraft>(createInitialDocumentDraft());
  const [collectionForm, setCollectionForm] = useState<SettlementDraft>(createInitialSettlementDraft());
  const [paymentForm, setPaymentForm] = useState<SettlementDraft>(createInitialSettlementDraft());
  const [adjustmentForm, setAdjustmentForm] = useState<AdjustmentDraft>(createInitialAdjustmentDraft());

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

    if (!normalizedSearch) return contacts;

    return contacts.filter((contact) => {
      const haystack = [
        contact.name,
        contact.phone,
        contact.email,
        contact.taxNumber,
        contact.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR");

      return haystack.includes(normalizedSearch);
    });
  }, [contacts, search]);

  const incomeCategories = useMemo(
    () =>
      categories.filter(
        (category) => category.categoryType === "INCOME" && category.scope !== "EVENT"
      ),
    [categories]
  );

  const expenseCategories = useMemo(
    () =>
      categories.filter(
        (category) => category.categoryType === "EXPENSE" && category.scope !== "EVENT"
      ),
    [categories]
  );

  const defaultAccountId = accounts[0]?.id ?? null;
  const defaultPaymentMethodId =
    paymentMethods.find((item) => item.methodType === "CASH")?.id ??
    paymentMethods[0]?.id ??
    null;

  const openDocuments = useMemo(
    () =>
      documents.filter(
        (document) =>
          document.status === "OPEN" || document.status === "PARTIALLY_SETTLED"
      ),
    [documents]
  );

  const closedDocuments = useMemo(
    () =>
      documents
        .filter((document) => document.status === "SETTLED" || document.status === "VOIDED")
        .slice(0, 20),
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
    () =>
      paymentMethods.map((method) => ({
        value: method.id,
        label: method.name,
      })),
    [paymentMethods]
  );

  const incomeCategoryOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      incomeCategories.map((category) => ({
        value: category.id,
        label: category.name,
        description: operationGroupText(category.operationGroup),
      })),
    [incomeCategories]
  );

  const expenseCategoryOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      expenseCategories.map((category) => ({
        value: category.id,
        label: category.name,
        description: operationGroupText(category.operationGroup),
      })),
    [expenseCategories]
  );

  const collectionDocumentOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      openIncomeDocuments.map((document) => ({
        value: document.id,
        label: `${formatMoney(document.remainingAmount)} kalan`,
        description: `Belge: ${formatDateLabel(document.issueDate)}${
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
        description: `Belge: ${formatDateLabel(document.issueDate)}${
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

  const creditorCount = useMemo(
    () => contacts.filter((contact) => Number(contact.currentBalance ?? 0) > 0).length,
    [contacts]
  );

  const debtorCount = useMemo(
    () => contacts.filter((contact) => Number(contact.currentBalance ?? 0) < 0).length,
    [contacts]
  );

  const loadBaseData = async (preferredContactId?: number | null) => {
    setLoadingPage(true);

    try {
      const [contactRes, accountRes, paymentRes, categoryRes] = await Promise.all([
        contactApi.list(),
        financeApi.accounts(),
        financeApi.paymentMethods(),
        financeApi.categories(),
      ]);

      const contactRows = (contactRes.data as ApiResponse<Contact[]>).data;
      const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
      const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
      const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;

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
          categoryRows.find((item) => item.categoryType === "INCOME" && item.scope !== "EVENT")
            ?.id ??
          null,
      }));

      setPayableForm((prev) => ({
        ...prev,
        categoryId:
          prev.categoryId ??
          categoryRows.find((item) => item.categoryType === "EXPENSE" && item.scope !== "EVENT")
            ?.id ??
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
      const payload = {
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

  const submitAdjustment = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || savingAction) return;

    setSavingAction(true);
    setPageError("");

    try {
      await contactApi.createMovement(selected.id, {
        movementDate: adjustmentForm.movementDate,
        movementType: "ADJUSTMENT",
        amount: Number(adjustmentForm.amount || 0),
        description: blankToNull(adjustmentForm.description),
      });

      setAdjustmentForm(createInitialAdjustmentDraft());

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
    window.scrollTo({ top: 0, behavior: "smooth" });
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
    const document =
      openIncomeDocuments.find((item) => item.id === documentId) ??
      openIncomeDocuments[0] ??
      null;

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
    const document =
      openExpenseDocuments.find((item) => item.id === documentId) ??
      openExpenseDocuments[0] ??
      null;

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
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Cari Hesaplar</div>
          <h2 className="page-title">Cari hesaplar</h2>
          <p className="page-subtitle">
            Müşteri, tedarikçi ve sanatçı alacak/borç takibini belge bazlı yönetin.
          </p>
        </div>

        <button type="button" className="btn-primary" onClick={openNewContactForm}>
          Yeni Cari
        </button>
      </div>

      {pageError && <p className="error-box">{pageError}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Toplam Cari" value={contacts.length} />
        <Metric title="Açık Alacak" value={formatMoney(totalReceivables)} />
        <Metric title="Açık Borç" value={formatMoney(totalPayables)} />
        <Metric title="Net Durum" value={formatMoney(netTotal)} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[0.95fr_1.35fr]">
        <section className="section-card">
          <div className="mb-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black">Cari listesi</h3>
                <p className="text-sm text-slate-500">
                  {creditorCount} alacaklı, {debtorCount} borçlu cari var.
                </p>
              </div>
              {loadingPage && <span className="text-sm font-bold text-slate-400">Yükleniyor...</span>}
            </div>

            <input
              className="input-field"
              placeholder="Cari adı, telefon veya e-posta ara..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          {contacts.length === 0 ? (
            <div className="empty-state">Henüz cari kaydı yok.</div>
          ) : filteredContacts.length === 0 ? (
            <div className="empty-state">Aramaya uygun cari bulunamadı.</div>
          ) : (
            <div className="space-y-3">
              {filteredContacts.map((contact) => {
                const isSelected = selectedId === contact.id;

                return (
                  <div
                    key={contact.id}
                    onClick={() => void selectContact(contact.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        void selectContact(contact.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    className={[
                      "cursor-pointer rounded-3xl border p-4 text-left transition",
                      isSelected
                        ? "border-slate-950 bg-slate-950 text-white shadow-lg"
                        : "border-stone-200 bg-white hover:border-orange-200 hover:bg-stone-50",
                    ].join(" ")}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="truncate text-base font-black">{contact.name}</div>
                          <span
                            className={
                              isSelected
                                ? "status-pill bg-white/15 text-white"
                                : "status-pill bg-slate-100 text-slate-700"
                            }
                          >
                            {contactTypeLabel(contact.contactType)}
                          </span>
                        </div>

                        <div className={isSelected ? "mt-1 text-sm text-slate-200" : "mt-1 text-sm text-slate-500"}>
                          {contact.phone || contact.email
                            ? [contact.phone, contact.email].filter(Boolean).join(" / ")
                            : "İletişim bilgisi yok"}
                        </div>

                        <div className={isSelected ? "mt-1 text-xs font-bold text-slate-300" : "mt-1 text-xs font-bold text-slate-400"}>
                          Son hareket: {formatDateLabel(contact.lastMovementDate)}
                        </div>
                      </div>

                      <span
                        className={
                          isSelected
                            ? "rounded-full bg-white/15 px-3 py-1 text-xs font-black text-white"
                            : balanceBadgeClass(contact.currentBalance)
                        }
                      >
                        {balanceHint(contact.currentBalance)}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <MiniStat
                        label="Alacak"
                        value={formatMoney(contact.openReceivableAmount)}
                        dark={isSelected}
                      />
                      <MiniStat
                        label="Borç"
                        value={formatMoney(contact.openPayableAmount)}
                        dark={isSelected}
                      />
                      <MiniStat
                        label="Net"
                        value={formatMoney(contact.currentBalance)}
                        dark={isSelected}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          startEditContact(contact);
                        }}
                        className={
                          isSelected
                            ? "rounded-2xl bg-white/15 px-3 py-2 text-xs font-black text-white"
                            : "rounded-2xl bg-stone-100 px-3 py-2 text-xs font-black text-slate-700"
                        }
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void deleteContact(contact);
                        }}
                        className={
                          isSelected
                            ? "rounded-2xl bg-red-500/20 px-3 py-2 text-xs font-black text-white"
                            : "rounded-2xl bg-red-50 px-3 py-2 text-xs font-black text-red-700"
                        }
                      >
                        Sil
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="space-y-4">
          {showContactForm && (
            <section className="section-card">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xl font-black">{editingId ? "Cariyi düzenle" : "Yeni cari"}</h3>
                  <p className="text-sm text-slate-500">
                    Cari kartını oluşturun veya mevcut bilgileri güncelleyin.
                  </p>
                </div>

                <button type="button" className="btn-secondary" onClick={closeContactForm}>
                  Kapat
                </button>
              </div>

              <form onSubmit={saveContact} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block md:col-span-2">
                  <span className="field-label">Cari adı</span>
                  <input
                    className="input-field"
                    value={contactForm.name}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, name: event.target.value }))
                    }
                    required
                  />
                </label>

                <SelectBox
                  label="Cari tipi"
                  value={contactForm.contactType}
                  options={contactTypeOptions}
                  onChange={(value) =>
                    setContactForm((prev) => ({ ...prev, contactType: value }))
                  }
                />

                <Field label="Açılış bakiyesi">
                  <input
                    className="input-field"
                    type="number"
                    step="0.01"
                    value={contactForm.openingBalance ?? 0}
                    onChange={(event) =>
                      setContactForm((prev) => ({
                        ...prev,
                        openingBalance: Number(event.target.value),
                      }))
                    }
                  />
                </Field>

                <Field label="Telefon">
                  <input
                    className="input-field"
                    value={contactForm.phone ?? ""}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, phone: event.target.value }))
                    }
                  />
                </Field>

                <Field label="E-posta">
                  <input
                    className="input-field"
                    value={contactForm.email ?? ""}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, email: event.target.value }))
                    }
                  />
                </Field>

                <Field label="Vergi no">
                  <input
                    className="input-field"
                    value={contactForm.taxNumber ?? ""}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, taxNumber: event.target.value }))
                    }
                  />
                </Field>

                <Field label="Not">
                  <input
                    className="input-field"
                    value={contactForm.notes ?? ""}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, notes: event.target.value }))
                    }
                  />
                </Field>

                <button className="btn-primary md:col-span-2" disabled={savingContact}>
                  {savingContact ? "Kaydediliyor..." : editingId ? "Cariyi Kaydet" : "Cari Ekle"}
                </button>
              </form>
            </section>
          )}

          <section className="section-card">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-xl font-black">Cari detayları</h3>
                <p className="text-sm text-slate-500">
                  Seçili carinin belgeleri, tahsilatları, ödemeleri ve hareket geçmişi.
                </p>
              </div>
              {selected && loadingDetails && (
                <span className="text-sm font-bold text-slate-400">Detaylar yükleniyor...</span>
              )}
            </div>

            {!selected ? (
              <div className="empty-state">Detayları görmek için cari listesinden bir kayıt seçin.</div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-3xl bg-stone-50 p-5">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-2xl font-black text-slate-950">{selected.name}</h4>
                        <span className="status-pill bg-slate-100 text-slate-700">
                          {contactTypeLabel(selected.contactType)}
                        </span>
                        <span className={balanceBadgeClass(selected.currentBalance)}>
                          {balanceHint(selected.currentBalance)}
                        </span>
                      </div>

                      <p className="mt-2 text-sm text-slate-500">
                        {[selected.phone, selected.email].filter(Boolean).join(" / ") ||
                          "İletişim bilgisi girilmemiş"}
                      </p>

                      <p className="mt-1 text-xs font-bold text-slate-400">
                        Son hareket: {formatDateLabel(selected.lastMovementDate)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                    <SummaryCard
                      title="Açık alacak"
                      value={formatMoney(selected.openReceivableAmount)}
                      hint="Cariye açık gelir belgeleri"
                    />
                    <SummaryCard
                      title="Açık borç"
                      value={formatMoney(selected.openPayableAmount)}
                      hint="Cariye açık gider belgeleri"
                    />
                    <SummaryCard
                      title="Net bakiye"
                      value={formatMoney(selected.currentBalance)}
                      hint={balanceHint(selected.currentBalance)}
                    />
                  </div>
                </div>

                <section className="rounded-3xl border border-stone-200 bg-white p-5">
                  <div className="mb-4">
                    <h4 className="text-lg font-black text-slate-950">Hızlı işlem</h4>
                    <p className="text-sm text-slate-500">
                      Bu cariye belge oluşturun veya açık belgeler üzerinden tahsilat/ödeme yapın.
                    </p>
                  </div>

                  <div className="mb-5 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-5">
                    {actionOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setActiveAction(option.value)}
                        className={
                          activeAction === option.value
                            ? "rounded-3xl bg-slate-950 p-4 text-left text-white shadow-sm"
                            : "rounded-3xl border border-stone-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:bg-stone-50 hover:shadow-md"
                        }
                      >
                        <div className="text-sm font-black">{option.label}</div>
                        <div
                          className={
                            activeAction === option.value
                              ? "mt-1 text-xs font-bold text-slate-300"
                              : "mt-1 text-xs font-bold text-slate-500"
                          }
                        >
                          {option.hint}
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="rounded-3xl bg-stone-50 p-4">
                    <div className="mb-4">
                      <h4 className="text-lg font-black text-slate-950">{actionTitle(activeAction)}</h4>
                      <p className="text-sm text-slate-500">{actionDescription(activeAction)}</p>
                    </div>

                    {activeAction === "RECEIVABLE" && (
                      <form onSubmit={submitReceivable} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <Field label="Tarih">
                          <input
                            className="input-field"
                            type="date"
                            value={receivableForm.movementDate}
                            onChange={(event) =>
                              setReceivableForm((prev) => ({
                                ...prev,
                                movementDate: event.target.value,
                              }))
                            }
                            required
                          />
                        </Field>

                        <SelectBox
                          label="Kategori"
                          value={receivableForm.categoryId ?? ""}
                          options={incomeCategoryOptions}
                          placeholder="Gelir kategorisi seçin"
                          searchable
                          onChange={(value) =>
                            setReceivableForm((prev) => ({ ...prev, categoryId: value }))
                          }
                        />

                        <Field label="Vade tarihi">
                          <input
                            className="input-field"
                            type="date"
                            value={receivableForm.dueDate}
                            onChange={(event) =>
                              setReceivableForm((prev) => ({ ...prev, dueDate: event.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Tutar">
                          <input
                            className="input-field"
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={receivableForm.amount}
                            onChange={(event) =>
                              setReceivableForm((prev) => ({
                                ...prev,
                                amount: Number(event.target.value),
                              }))
                            }
                            required
                          />
                        </Field>

                        <label className="block md:col-span-2">
                          <span className="field-label">Açıklama</span>
                          <input
                            className="input-field"
                            value={receivableForm.description}
                            onChange={(event) =>
                              setReceivableForm((prev) => ({
                                ...prev,
                                description: event.target.value,
                              }))
                            }
                          />
                        </label>

                        <button className="btn-primary md:col-span-2" disabled={savingAction}>
                          {savingAction ? "Kaydediliyor..." : "Alacak Oluştur"}
                        </button>
                      </form>
                    )}

                    {activeAction === "PAYABLE" && (
                      <form onSubmit={submitPayable} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <Field label="Tarih">
                          <input
                            className="input-field"
                            type="date"
                            value={payableForm.movementDate}
                            onChange={(event) =>
                              setPayableForm((prev) => ({
                                ...prev,
                                movementDate: event.target.value,
                              }))
                            }
                            required
                          />
                        </Field>

                        <SelectBox
                          label="Kategori"
                          value={payableForm.categoryId ?? ""}
                          options={expenseCategoryOptions}
                          placeholder="Gider kategorisi seçin"
                          searchable
                          onChange={(value) =>
                            setPayableForm((prev) => ({ ...prev, categoryId: value }))
                          }
                        />

                        <Field label="Vade tarihi">
                          <input
                            className="input-field"
                            type="date"
                            value={payableForm.dueDate}
                            onChange={(event) =>
                              setPayableForm((prev) => ({ ...prev, dueDate: event.target.value }))
                            }
                          />
                        </Field>

                        <Field label="Tutar">
                          <input
                            className="input-field"
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={payableForm.amount}
                            onChange={(event) =>
                              setPayableForm((prev) => ({
                                ...prev,
                                amount: Number(event.target.value),
                              }))
                            }
                            required
                          />
                        </Field>

                        <label className="block md:col-span-2">
                          <span className="field-label">Açıklama</span>
                          <input
                            className="input-field"
                            value={payableForm.description}
                            onChange={(event) =>
                              setPayableForm((prev) => ({
                                ...prev,
                                description: event.target.value,
                              }))
                            }
                          />
                        </label>

                        <button className="btn-primary md:col-span-2" disabled={savingAction}>
                          {savingAction ? "Kaydediliyor..." : "Borç Oluştur"}
                        </button>
                      </form>
                    )}

                    {activeAction === "COLLECTION" && (
                      <>
                        {openIncomeDocuments.length === 0 ? (
                          <div className="empty-state">
                            Bu cariye ait açık alacak belgesi yok. Önce alacak oluşturun.
                          </div>
                        ) : (
                          <form onSubmit={submitCollection} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            <label className="block md:col-span-2">
                              <SelectBox
                                label="Açık alacak belgesi"
                                value={collectionForm.documentId ?? ""}
                                options={collectionDocumentOptions}
                                placeholder="Tahsilat yapılacak belgeyi seçin"
                                searchable
                                onChange={(value) => {
                                  const document = openIncomeDocuments.find((item) => item.id === value);
                                  setCollectionForm((prev) => ({
                                    ...prev,
                                    documentId: value,
                                    amount: document?.remainingAmount ?? prev.amount,
                                  }));
                                }}
                              />
                            </label>

                            <Field label="Tarih">
                              <input
                                className="input-field"
                                type="date"
                                value={collectionForm.movementDate}
                                onChange={(event) =>
                                  setCollectionForm((prev) => ({
                                    ...prev,
                                    movementDate: event.target.value,
                                  }))
                                }
                                required
                              />
                            </Field>

                            <Field label="Tutar">
                              <input
                                className="input-field"
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={collectionForm.amount}
                                onChange={(event) =>
                                  setCollectionForm((prev) => ({
                                    ...prev,
                                    amount: Number(event.target.value),
                                  }))
                                }
                                required
                              />
                            </Field>

                            <SelectBox
                              label="Hesap"
                              value={collectionForm.accountId ?? ""}
                              options={accountOptions}
                              placeholder="Hesap seçin"
                              onChange={(value) =>
                                setCollectionForm((prev) => ({ ...prev, accountId: value }))
                              }
                            />

                            <SelectBox
                              label="Ödeme yöntemi"
                              value={collectionForm.paymentMethodId ?? ""}
                              options={paymentMethodOptions}
                              placeholder="Yöntem seçin"
                              onChange={(value) =>
                                setCollectionForm((prev) => ({
                                  ...prev,
                                  paymentMethodId: value,
                                }))
                              }
                            />

                            <label className="block md:col-span-2">
                              <span className="field-label">Not</span>
                              <input
                                className="input-field"
                                value={collectionForm.description}
                                onChange={(event) =>
                                  setCollectionForm((prev) => ({
                                    ...prev,
                                    description: event.target.value,
                                  }))
                                }
                              />
                            </label>

                            <button className="btn-primary md:col-span-2" disabled={savingAction}>
                              {savingAction ? "Kaydediliyor..." : "Tahsilat Gir"}
                            </button>
                          </form>
                        )}
                      </>
                    )}

                    {activeAction === "PAYMENT" && (
                      <>
                        {openExpenseDocuments.length === 0 ? (
                          <div className="empty-state">
                            Bu cariye ait açık borç belgesi yok. Önce borç oluşturun.
                          </div>
                        ) : (
                          <form onSubmit={submitPayment} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                            <label className="block md:col-span-2">
                              <SelectBox
                                label="Açık borç belgesi"
                                value={paymentForm.documentId ?? ""}
                                options={paymentDocumentOptions}
                                placeholder="Ödeme yapılacak belgeyi seçin"
                                searchable
                                onChange={(value) => {
                                  const document = openExpenseDocuments.find((item) => item.id === value);
                                  setPaymentForm((prev) => ({
                                    ...prev,
                                    documentId: value,
                                    amount: document?.remainingAmount ?? prev.amount,
                                  }));
                                }}
                              />
                            </label>

                            <Field label="Tarih">
                              <input
                                className="input-field"
                                type="date"
                                value={paymentForm.movementDate}
                                onChange={(event) =>
                                  setPaymentForm((prev) => ({
                                    ...prev,
                                    movementDate: event.target.value,
                                  }))
                                }
                                required
                              />
                            </Field>

                            <Field label="Tutar">
                              <input
                                className="input-field"
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={paymentForm.amount}
                                onChange={(event) =>
                                  setPaymentForm((prev) => ({
                                    ...prev,
                                    amount: Number(event.target.value),
                                  }))
                                }
                                required
                              />
                            </Field>

                            <SelectBox
                              label="Hesap"
                              value={paymentForm.accountId ?? ""}
                              options={accountOptions}
                              placeholder="Hesap seçin"
                              onChange={(value) =>
                                setPaymentForm((prev) => ({ ...prev, accountId: value }))
                              }
                            />

                            <SelectBox
                              label="Ödeme yöntemi"
                              value={paymentForm.paymentMethodId ?? ""}
                              options={paymentMethodOptions}
                              placeholder="Yöntem seçin"
                              onChange={(value) =>
                                setPaymentForm((prev) => ({
                                  ...prev,
                                  paymentMethodId: value,
                                }))
                              }
                            />

                            <label className="block md:col-span-2">
                              <span className="field-label">Not</span>
                              <input
                                className="input-field"
                                value={paymentForm.description}
                                onChange={(event) =>
                                  setPaymentForm((prev) => ({
                                    ...prev,
                                    description: event.target.value,
                                  }))
                                }
                              />
                            </label>

                            <button className="btn-primary md:col-span-2" disabled={savingAction}>
                              {savingAction ? "Kaydediliyor..." : "Ödeme Gir"}
                            </button>
                          </form>
                        )}
                      </>
                    )}

                    {activeAction === "ADJUSTMENT" && (
                      <form onSubmit={submitAdjustment} className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <Field label="Tarih">
                          <input
                            className="input-field"
                            type="date"
                            value={adjustmentForm.movementDate}
                            onChange={(event) =>
                              setAdjustmentForm((prev) => ({
                                ...prev,
                                movementDate: event.target.value,
                              }))
                            }
                            required
                          />
                        </Field>

                        <Field label="Tutar">
                          <input
                            className="input-field"
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={adjustmentForm.amount}
                            onChange={(event) =>
                              setAdjustmentForm((prev) => ({
                                ...prev,
                                amount: Number(event.target.value),
                              }))
                            }
                            required
                          />
                        </Field>

                        <label className="block md:col-span-2">
                          <span className="field-label">Açıklama</span>
                          <input
                            className="input-field"
                            value={adjustmentForm.description}
                            onChange={(event) =>
                              setAdjustmentForm((prev) => ({
                                ...prev,
                                description: event.target.value,
                              }))
                            }
                          />
                        </label>

                        <button className="btn-primary md:col-span-2" disabled={savingAction}>
                          {savingAction ? "Kaydediliyor..." : "Düzeltme Kaydet"}
                        </button>
                      </form>
                    )}
                  </div>
                </section>

                <section className="rounded-3xl border border-stone-200 bg-white p-5">
                  <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <h4 className="text-lg font-black text-slate-950">Belge ve hareketler</h4>
                      <p className="text-sm text-slate-500">
                        Açık belgeler, kapanan belgeler ve tüm hareket geçmişi.
                      </p>
                    </div>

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

                  {activeTab === "OPEN" && (
                    <div className="space-y-3">
                      {openDocuments.length === 0 ? (
                        <div className="empty-state">Açık belge yok.</div>
                      ) : (
                        openDocuments.map((document) => (
                          <DocumentCard
                            key={document.id}
                            document={document}
                            actionLabel={
                              document.documentType === "INCOME" ? "Tahsilat Gir" : "Ödeme Gir"
                            }
                            onAction={() =>
                              document.documentType === "INCOME"
                                ? openCollectionAction(document.id)
                                : openPaymentAction(document.id)
                            }
                          />
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === "CLOSED" && (
                    <div className="space-y-3">
                      {closedDocuments.length === 0 ? (
                        <div className="empty-state">Kapanmış belge yok.</div>
                      ) : (
                        closedDocuments.map((document) => (
                          <DocumentCard key={document.id} document={document} />
                        ))
                      )}
                    </div>
                  )}

                  {activeTab === "HISTORY" && (
                    <div className="space-y-3">
                      {movements.length === 0 ? (
                        <div className="empty-state">Hareket geçmişi yok.</div>
                      ) : (
                        movements.map((movement) => (
                          <MovementCard
                            key={movement.id}
                            movement={movement}
                            deleting={deletingMovementId === movement.id}
                            disabled={savingAction}
                            onDelete={() => deleteMovement(movement)}
                          />
                        ))
                      )}
                    </div>
                  )}
                </section>
              </div>
            )}
          </section>
        </div>
      </div>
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
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-black text-slate-950">
              {formatDocumentKind(document.documentType)}
            </span>
            <span className={documentStatusClass(document.status)}>
              {documentStatusLabel(document.status)}
            </span>
          </div>

          <div className="mt-1 text-sm text-slate-500">
            Belge tarihi: {formatDateLabel(document.issueDate)}
            {document.dueDate ? ` • Vade: ${formatDateLabel(document.dueDate)}` : ""}
          </div>

          {document.description && (
            <div className="mt-1 text-sm text-slate-500">{document.description}</div>
          )}
        </div>

        {actionLabel && onAction && (
          <button type="button" className="btn-secondary" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
        <MiniStat label="Toplam" value={formatMoney(document.totalAmount)} />
        <MiniStat
          label="Kapanan"
          value={formatMoney(document.settledAmount)}
        />
        <MiniStat
          label="Kalan"
          value={formatMoney(document.remainingAmount)}
          highlight
        />
        <MiniStat label="Son hareket" value={formatDateLabel(document.lastSettlementDate)} />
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
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-black text-slate-950">
              {movementTypeLabel(movement.movementType)}
            </span>

            {movement.documentId != null && (
              <span className="status-pill bg-slate-100 text-slate-700">Belge</span>
            )}

            {movement.settlementId != null && (
              <span className="status-pill bg-emerald-100 text-emerald-800">
                Tahsilat/Ödeme
              </span>
            )}

            {movement.financialTransactionId != null && (
              <span className="status-pill bg-blue-100 text-blue-800">Finans bağlı</span>
            )}
          </div>

          <div className="mt-1 text-sm text-slate-500">
            {formatDateLabel(movement.movementDate)}
            {movement.description ? ` • ${movement.description}` : ""}
          </div>

          {movement.remainingDocumentAmount != null && (
            <div className="mt-2 text-xs font-bold text-slate-400">
              Kalan belge tutarı: {formatMoney(movement.remainingDocumentAmount)}
            </div>
          )}
        </div>

        <div className="flex flex-col items-start gap-2 text-left lg:items-end lg:text-right">
          <div className="font-black text-slate-950">{formatMoney(movement.amount)}</div>
          <div className="text-xs font-bold text-slate-400">
            Etki: {formatMoney(movement.balanceDelta)}
          </div>

          <button
            type="button"
            onClick={onDelete}
            disabled={deleting || disabled}
            className="rounded-2xl bg-red-50 px-3 py-2 text-xs font-black text-red-700 disabled:opacity-60"
          >
            {deleting ? "Siliniyor..." : "Sil"}
          </button>
        </div>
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

function Metric({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{title}</div>
      <div className="metric-value">{value}</div>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  hint,
}: {
  title: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="font-black text-slate-950">{title}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{value}</div>
      <div className="mt-1 text-sm text-slate-500">{hint}</div>
    </div>
  );
}

function MiniStat({
  label,
  value,
  dark = false,
  highlight = false,
}: {
  label: string;
  value: string | number;
  dark?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      className={
        dark
          ? "rounded-2xl bg-white/10 px-3 py-3"
          : highlight
            ? "rounded-2xl bg-orange-50 px-3 py-3"
            : "rounded-2xl bg-stone-50 px-3 py-3"
      }
    >
      <div
        className={
          dark
            ? "text-xs font-bold uppercase tracking-[0.18em] text-slate-200"
            : highlight
              ? "text-xs font-bold uppercase tracking-[0.18em] text-orange-700"
              : "text-xs font-bold uppercase tracking-[0.18em] text-slate-400"
        }
      >
        {label}
      </div>
      <div
        className={
          dark
            ? "mt-1 text-sm font-black text-white"
            : highlight
              ? "mt-1 text-sm font-black text-orange-900"
              : "mt-1 text-sm font-black text-slate-950"
        }
      >
        {value}
      </div>
    </div>
  );
}

function balanceHint(amount?: number | null) {
  if (Number(amount || 0) > 0) return "Alacak var";
  if (Number(amount || 0) < 0) return "Borç var";
  return "Dengede";
}

function balanceBadgeClass(amount?: number | null) {
  if (Number(amount || 0) > 0) return "status-pill bg-emerald-100 text-emerald-800";
  if (Number(amount || 0) < 0) return "status-pill bg-amber-100 text-amber-800";
  return "status-pill bg-slate-100 text-slate-700";
}

function contactTypeLabel(value: ContactType) {
  return contactTypeOptions.find((item) => item.value === value)?.label ?? value;
}

function movementTypeLabel(value: ContactMovementType) {
  const labels: Record<ContactMovementType, string> = {
    RECEIVABLE: "Alacak",
    COLLECTION: "Tahsilat",
    PAYABLE: "Borç",
    PAYMENT: "Ödeme",
    ADJUSTMENT: "Düzeltme",
  };
  return labels[value];
}

function documentStatusLabel(value: FinanceDocumentStatus) {
  const labels: Record<FinanceDocumentStatus, string> = {
    OPEN: "Açık",
    PARTIALLY_SETTLED: "Kısmi kapandı",
    SETTLED: "Kapandı",
    VOIDED: "İptal",
  };
  return labels[value];
}

function documentStatusClass(value: FinanceDocumentStatus) {
  if (value === "OPEN") return "status-pill bg-amber-100 text-amber-800";
  if (value === "PARTIALLY_SETTLED") return "status-pill bg-blue-100 text-blue-800";
  if (value === "SETTLED") return "status-pill bg-emerald-100 text-emerald-800";
  return "status-pill bg-red-100 text-red-800";
}

function formatDocumentKind(type: FinanceDocumentType) {
  return type === "INCOME" ? "Alacak" : "Borç";
}

function actionTitle(action: ActionMode) {
  const labels: Record<ActionMode, string> = {
    RECEIVABLE: "Alacak oluştur",
    PAYABLE: "Borç oluştur",
    COLLECTION: "Tahsilat gir",
    PAYMENT: "Ödeme gir",
    ADJUSTMENT: "Düzeltme",
  };
  return labels[action];
}

function actionDescription(action: ActionMode) {
  const labels: Record<ActionMode, string> = {
    RECEIVABLE: "Cariye yeni bir alacak belgesi açın.",
    PAYABLE: "Cariye yeni bir borç belgesi açın.",
    COLLECTION: "Açık alacak belgesinden tahsilat alın.",
    PAYMENT: "Açık borç belgesine ödeme girin.",
    ADJUSTMENT: "Belgesiz manuel bakiye düzeltmesi yapın.",
  };
  return labels[action];
}

function operationGroupText(value?: string | null) {
  const labels: Record<string, string> = {
    GENERAL_EXPENSE: "Genel gider",
    FIXED_STAFF: "Sabit personel",
    EXTRA_STAFF: "Ek personel",
    INVENTORY_CONSUMPTION: "Stok tüketim",
    INVENTORY_WASTE: "Stok fire",
    CURRENT_ACCOUNT: "Cari",
    RESERVATION_DEPOSIT: "Rezervasyon kaporası",
    RESERVATION_BALANCE: "Rezervasyon kalan ödeme",
    EVENT_REVENUE: "Etkinlik geliri",
    EVENT_EXPENSE: "Etkinlik gideri",
    OTHER: "Diğer",
  };

  return value ? labels[value] ?? value : "";
}

function formatDateLabel(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("tr-TR").format(date);
}

function blankToNull(value?: string | null) {
  return value && value.trim() ? value.trim() : null;
}