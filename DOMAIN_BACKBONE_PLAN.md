# Domain Backbone Plan

## Goal

Mevcut sistemde veri var, ama veri dili eksik.
Bir finans kaydinin:

- neye ait oldugu
- neden olustugu
- raporda hangi ana kaleme girmesi gerektigi

net degil.

Bu plan, backend tarafinda eklenecek ortak siniflandirma omurgasini tarif eder.

## Current State

Backend'te su alanlar zaten var:

- `FinancialCategory.scope`
- `FinancialCategory.parentId`
- `FinancialTransaction.eventId`
- `FinancialTransaction.categoryId`
- `FinancialTransaction.guestCount`
- `Employee.employeeType`
- `EventInventoryUsage.consumptionPerPerson`
- `EventInventoryUsage.wastePerPerson`

Bu nedenle sifirdan yeni muhasebe sistemi kurmaya gerek yok.
Asil eksik, ortak bir operasyon sinifi.

## Proposed Additions

### 1. FinancialCategory.operationGroup

Yeni enum:

- `GENERAL_EXPENSE`
- `FIXED_STAFF`
- `EXTRA_STAFF`
- `INVENTORY_CONSUMPTION`
- `INVENTORY_WASTE`
- `CURRENT_ACCOUNT`
- `RESERVATION_DEPOSIT`
- `RESERVATION_BALANCE`
- `EVENT_REVENUE`
- `EVENT_EXPENSE`
- `OTHER`

Amaç:

- kategori sadece gelir/gider olmasin
- ayni zamanda operasyonel anlam tasimaya baslasin

Bu alan raporlama tarafinda ana kalemleri sabitler.

### 2. FinancialTransaction.operationSource

Yeni enum:

- `MANUAL`
- `RESERVATION_PAYMENT`
- `EVENT_REVENUE`
- `COMPANY_EXPENSE`
- `STAFF_PAYOUT`
- `INVENTORY_USAGE`
- `INVENTORY_WASTE`
- `CONTACT_COLLECTION`
- `CONTACT_PAYMENT`
- `SYSTEM_ADJUSTMENT`

Amaç:

- bir finans kaydinin nereden dogdugu net olsun
- manuel kayit ile sistemin otomatik urettigi kayit ayrissin

### 3. FinancialTransaction.operationContext

Yeni enum:

- `COMPANY`
- `EVENT`
- `BUSINESS_DAY`
- `CONTACT`
- `RESERVATION`

Amaç:

- ayni kayit birden fazla rapor baglaminda kullanilabilsin
- filtreleme ve rapor ayrisma mantigi sade olsun

### 4. FinancialTransaction.referenceId

Yeni alan:

- `referenceId bigint null`

Kullanim:

- rezervasyon odemesi ise reservation id
- personel hakedisi ise payout id
- stok tuketimi ise usage id

Bu alan sayesinde otomatik uretilen kayitlar geriye dogru izlenebilir.

### 5. Optional BusinessDay Table

Ilk adimda zorunlu degil.
Ama ikinci backend sprintinde eklenmesi tavsiye edilir.

Onerilen alanlar:

- `reportDate`
- `openingCash`
- `managementCashIn`
- `managementCashOut`
- `actualCash`
- `expectedCash`
- `cashDifference`
- `notes`
- `status`

Not:
Su anki `daily_cash_reports` tablosu bu ihtiyacin buyuk kismini zaten tasiyor.
Ilk etapta yeni tablo yerine mevcut tabloyu `BusinessDay` mantigiyla kullanmak daha hizli olur.

## Required Backend Files

Bu alanlar eklenecekse dokunulacak yerler:

- `common/enums`
- `finance/entity/FinancialCategory.java`
- `finance/entity/FinancialTransaction.java`
- `finance/dto/FinancialCategoryRequest.java`
- `finance/dto/FinancialCategoryResponse.java`
- `finance/dto/FinancialTransactionRequest.java`
- `finance/dto/FinancialTransactionResponse.java`
- `finance/service/FinanceService.java`
- ilgili Flyway migration dosyalari

## Migration Order

### Step 1

Yeni enumlari ekle:

- `OperationGroup`
- `OperationSource`
- `OperationContext`

### Step 2

Migration:

- `financial_categories.operation_group varchar(...) not null default 'OTHER'`
- `financial_transactions.operation_source varchar(...) not null default 'MANUAL'`
- `financial_transactions.operation_context varchar(...) not null default 'COMPANY'`
- `financial_transactions.reference_id bigint null`

### Step 3

Entity ve DTO'lari guncelle.

### Step 4

`FinanceService.createCategory` icinde `operationGroup` set et.

### Step 5

`FinanceService.createTransactionEntity` icinde:

- kategoriye gore varsayilan `operationContext`
- request'e gore `operationSource`
- gerekiyorsa `referenceId`

### Step 6

Otomatik uretilen kayitlarin geldigi servisleri guncelle:

- staff payout
- inventory usage
- reservation payment
- company expense

## Minimum Mapping Rules

Ilk kurulum icin tavsiye edilen kural seti:

- `Sabit Personel` kategorisi -> `FIXED_STAFF`
- `Ek Personel` kategorisi -> `EXTRA_STAFF`
- `Stok Tuketim` kategorisi -> `INVENTORY_CONSUMPTION`
- `Stok Fire` kategorisi -> `INVENTORY_WASTE`
- `Genel Giderler` kategorisi -> `GENERAL_EXPENSE`
- `Rezervasyon Kaporasi` kategorisi -> `RESERVATION_DEPOSIT`
- `Cari` kategorisi -> `CURRENT_ACCOUNT`

## Why This Matters

Bu omurga eklenmeden:

- raporlar var ama birbirine tam baglanmiyor
- personel, stok ve gider ayni maliyet dilinde konusmuyor
- rezervasyon kaporasi muhasebede ayri bir is sinifi gibi davranmiyor

Bu omurga eklendiginde:

- gun sonu raporu daha dogru bloklara ayrilir
- sirket giderleri gercek ana kalemler halinde toplanir
- sabit ve ek personel raporda net ayrisir
- stok tuketim ve fire ayni maliyet modeline oturur
- Genresman benzeri sade ekranlarin arkasinda daha saglam veri anlamı olur

## Recommended Next Coding Step

Siradaki backend turunda once `FinancialCategory.operationGroup` eklenmeli.

Sebep:

- en az riskli genisleme bu
- frontend zaten parent category mantigina hazir
- ana gider kalemi, sabit personel, ek personel ve stok/fire ayrimi once kategoride netlesirse transaction katmani daha temiz ilerler
