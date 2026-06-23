# Dada Venue Ops Product Roadmap

## 1. Problem Statement

Mevcut uygulama teknik olarak birden fazla ihtiyacı kapsıyor:

- etkinlik planlama
- rezervasyon ve kapora takibi
- günlük kasa
- şirket giderleri
- cari hareketler
- personel hakedişi
- stok, tüketim ve fire
- finansal raporlar

Ancak ürün omurgası hala `etkinlik merkezli`.
Müşteri ise sistemi artık `mekan operasyon + muhasebe + rezervasyon yönetimi` için kullanmak istiyor.

Bu nedenle mevcut ürünün ana problemi özellik eksikliği değil, şu üç konudur:

1. Bilgi mimarisi dağınık.
2. Gerçek operasyon akışı ile ekran akışı uyuşmuyor.
3. Finans, personel, stok ve rezervasyon birbirine bağlı hissettirmiyor.

## 2. Customer Intent

Müşterinin talebi özetle şudur:

- Mekanın tüm gelir/gider akışını tek yerden yönetmek.
- Etkinlikli ve etkinliksiz günleri aynı sistemde takip etmek.
- Gün sonu operasyon raporunu Excel yerine sistemden almak.
- Sabit personel, ek personel, stok tüketimi ve fireyi maliyetle ilişkilendirmek.
- Rezervasyon, kapora ve banka ödemelerini operasyonun doğal parçası olarak yönetmek.
- Kullandıkları `Genresman` benzeri, çok basit bir arayüz görmek.

## 3. Key Findings From Current Codebase

Mevcut sistemde ihtiyaçların önemli bölümü zaten mevcut:

- Günlük kasa ve finans hareketleri var.
- Şirket giderleri var.
- Personel modülünde `FIXED` ve `EXTRA` ayrımı var.
- Stok/tüketim/fire ve kişi başı hesap desteği var.
- Rezervasyon ve kapora ödemeleri finansa işleniyor.
- Etkinlik bazlı gelir/gider ve karlılık raporu var.

Asıl kopukluklar:

### 3.1 Product language mismatch

Arayüz ve menü dili hala “Etkinlik Operasyon Paneli” mantığında.
Oysa müşteri artık günlük işletme yönetimi görmek istiyor.

### 3.2 Reservation flow is too strict

Şu anda rezervasyon açmak için etkinliğin maliyet, tüketim ve fiyatlama olarak finalize edilmiş olması gerekiyor.
Gerçek operasyon ise bunun tersi:

- önce rezervasyon alınır
- kapora girilir
- ödeme banka/nakit/kart olarak kaydedilir
- fiyat/maliyet sonradan netleşebilir

### 3.3 Finance model exists, but user flow is fragmented

Aynı iş birkaç ayrı sayfaya dağılmış durumda:

- günlük hareket
- şirket gideri
- personel
- stok/fire
- finans raporu

Kullanıcı tek bir “iş günü” akışı görmek istiyor.

## 4. What The Excel Actually Represents

Paylaşılan Excel dosyası basit bir örnek değil; müşterinin gerçek ürün zihnini gösteriyor.

Workbook yapısında şunlar var:

- günlük sayfalar (`1` - `31`)
- genel toplam (`GN TOPLAM`)
- kasa nakit çıkışları
- organizasyon bazlı değerlendirme
- servis hakediş tablosu

CSV örneğinde görülen ana bloklar:

- günlük toplam ciro
- kuver / kişi sayısı
- bilet kanalları
- salon satışı
- günlük nakit / kredi kartı
- günlük kasadan harcamalar
- yönetime teslim edilmesi gereken nakit
- cari açıklaması
- işletme giderleri
- sanatçı gideri
- personel yemek
- içecek maliyeti / ikram
- kapanış değerlendirmesi

Bu bize şunu söylüyor:

`Ana ekran event değil, gün sonu operasyonudur.`

## 5. Reference Product Direction

`Genresman` için kamuya açık yeterli ürün detayı bulunamadı.
Bu nedenle yön belirlerken şu iki kaynağa dayandık:

- müşterinin Excel işleyişi
- benzer açık ürün desenleri

Benzer ürünlerde ortak yapı:

- elektronik rezervasyon defteri
- sade günlük operasyon ekranı
- guestbook / cari / müşteri geçmişi
- rezervasyon ve tahsilatın aynı akışta olması
- operasyon raporlarının gün bazlı okunması

## 6. Target Product Vision

Ürün artık şu şekilde tanımlanmalı:

`Dada Venue Ops: mekanın günlük operasyon, rezervasyon, muhasebe ve etkinlik yönetim sistemi`

Burada:

- `etkinlik` ana ürün değil, alt modül
- `gün` ana operasyon birimi
- `finans hareketi` ana kayıt birimi
- tüm raporlar aynı veri modelinden beslenmeli

## 7. Proposed Information Architecture

İlk sadeleştirilmiş ana menü:

1. `Bugün`
2. `Rezervasyonlar`
3. `Etkinlikler`
4. `Cari`
5. `Stok & Personel`
6. `Raporlar`
7. `Ayarlar`

### 7.1 Bugün

Sistemin ana ekranı burası olmalı.
Tek sayfada şu bloklar bulunmalı:

- gün özeti
- gelirler
- kasa çıkışları
- banka / kart / nakit dağılımı
- sabit personel
- ek personel
- stok tüketim / fire
- cari tahsilat / ödeme
- yönetime teslim edilen tutar
- gün sonu notu

### 7.2 Rezervasyonlar

İki alt görünüm:

- günlük rezervasyon defteri
- tüm rezervasyonlar / kapora takibi

Burada kullanıcı şu işlemleri yapabilmeli:

- telefonla rezervasyon aç
- masa / kişi / not gir
- kapora al
- banka referansı gir
- otomatik / manuel rezervasyon ayrımı yap
- no-show / iptal / tamamlandı yönet

### 7.3 Etkinlikler

Etkinlik modülü sadeleşmeli.
Etkinlik sadece şu durumlarda özel modül olmalı:

- biletli etkinlik
- organizasyon bazlı karlılık takibi
- sanatçı / özel gider yönetimi

### 7.4 Stok & Personel

Tek çatıda iki alan:

- stok ve fire
- personel ve hakediş

Çünkü müşterinin günlük operasyonunda bunlar aynı maliyet katmanı.

### 7.5 Raporlar

Raporlar üç ana görünümde toplanmalı:

- gün sonu raporu
- organizasyon bazlı değerlendirme
- genel toplam

Bu zaten müşterinin Excel mantığı ile uyumlu.

## 8. Proposed Domain Model

Ana veri modeli `FinancialTransaction` etrafında dönmeli; fakat daha anlamlı etiketlerle.

### 8.1 Core entities

- `BusinessDay`
- `FinancialTransaction`
- `Reservation`
- `ReservationPayment`
- `Event`
- `Contact`
- `Employee`
- `ServiceShift`
- `ServicePayout`
- `InventoryItem`
- `InventoryUsage`
- `ExpenseCategory`
- `RevenueCategory`

### 8.2 New conceptual rule

Her finans hareketi iki eksende sınıflanmalı:

#### Source

Hareketin nereden geldiği:

- reservation_deposit
- reservation_balance
- door_sale
- ticket_platform
- salon_sale
- current_account_collection
- current_account_payment
- fixed_staff_cost
- extra_staff_cost
- inventory_consumption
- inventory_waste
- company_expense
- event_expense

#### Context

Hareketin hangi bağlama ait olduğu:

- business_day
- event
- company

Bu sayede tek veri kaydı hem şu raporlarda kullanılabilir:

- gün sonu
- etkinlik karlılığı
- genel muhasebe özeti
- kategori bazlı dağılım

### 8.3 BusinessDay entity

Yeni bir `BusinessDay` kavramı eklenmeli.
Bu entity şunları bağlamalı:

- tarih
- açılış kasası
- yönetimden gelen
- gün içi gelirler
- gün içi giderler
- reel kasa
- yönetim teslimatı
- kapanış farkı
- kapanış notu

Bu, sistemin gerçek ana omurgası olur.

## 9. Category Model Redesign

Müşteri talebine uygun önerilen ana kategori yapısı:

### Income

- rezervasyon kaporası
- rezervasyon kalan ödeme
- bilet platformu
- kapı satışı
- salon / masa satışı
- cari tahsilat
- sponsor / diğer gelir

### Expense

- genel giderler
- sabit personel
- ek personel
- stok tüketim
- stok fire
- personel yemek
- sanatçı gideri
- teknik gider
- organizasyon gideri
- cari ödeme

Not:
`Genel giderler` şirketin ana gider kalemi olarak özel görünmelidir.

## 10. Reservation Model Redesign

Şu anda rezervasyon akışı gereğinden fazla event-finalization bağımlı.
Yeni akış şöyle olmalı:

1. rezervasyon aç
2. kanal seç
3. kişi sayısı / masa / iletişim gir
4. kapora hedefi gir
5. ödeme al veya sonra işaretle
6. banka referansı / açıklama ekle
7. etkinlik gününde tamamla / no-show / iptal yap

### Reservation statuses

- `NEW`
- `CONFIRMED`
- `DEPOSIT_PENDING`
- `PARTIALLY_PAID`
- `PAID`
- `NO_SHOW`
- `CANCELLED`
- `COMPLETED`

### Reservation channels

- `PHONE`
- `WALK_IN`
- `INSTAGRAM`
- `WHATSAPP`
- `AUTOMATIC`
- `OTHER`

Bu müşteri gerçekliği ile çok daha uyumlu olur.

## 11. Inventory And Waste Model Redesign

Mevcut yapı teknik olarak iyi, fakat ürün dili sadeleşmeli.

Müşteri ihtiyacı:

- fire miktarı kişi başı gösterilsin
- birim şişe veya miligram olarak takip edilsin
- stok maliyeti günlük ve etkinlik bazında raporlansın

Öneri:

- `bottle_volume_ml` görünür kalsın
- arayüzde `şişe`, `ml`, `gr`, `adet` net dilde gösterilsin
- raporlarda şu alanlar zorunlu olsun:
  - toplam tüketim
  - toplam fire
  - kişi başı tüketim
  - kişi başı fire
  - toplam maliyet

## 12. Staff Model Redesign

Müşteri sabit personelin listeden gelmesini istiyor.
Bu nedenle hakediş akışı günlük operasyon ekranına bağlanmalı.

### Required behavior

- sabit personel varsayılan listede gelsin
- o gün çalışmayan sabit personel çıkarılabilsin
- ek personel ayrıca eklenebilsin
- günlük ücret ve puan mantığı birlikte desteklensin
- hakediş ve maliyet otomatik finans hareketi üretsin

### Recommended split

- `Employee` = ana personel kartı
- `ShiftAssignment` = o gün çalışan kadro
- `ServicePayout` = hakediş çıktısı

## 13. Reporting Strategy

Raporlar müşterinin Excel zihnine göre yeniden düzenlenmeli.

### 13.1 Day-End Report

Bloklar:

- ciro özeti
- kişi / kuver özeti
- gelir kanalları
- kasa çıkışları
- cari hareketler
- yönetime teslim edilen tutar
- reel kasa farkı
- stok maliyeti / ikram / fire
- personel maliyetleri
- kapanış notu

### 13.2 Organization-Based Evaluation

Bloklar:

- etkinlik geliri
- etkinlik gideri
- rezervasyon performansı
- stok/personel maliyeti
- net karlılık

### 13.3 General Totals

Bloklar:

- dönem toplam gelir
- dönem toplam gider
- kategori dağılımı
- şirket giderleri
- cari tahsilat / ödeme
- personel ve stok toplam maliyetleri

## 14. UX Principles

Müşterinin açık isteği: `hiçbir şey bilmeyen biri kullanabilsin`.

Bu nedenle arayüz ilkeleri:

1. Bir ekranda tek ana amaç olsun.
2. Formlar kısa ve kademeli olsun.
3. Kullanıcıya teknik tablo değil, iş dili gösterilsin.
4. Aynı veriyi iki farklı yerde tekrar girmek gerekmemeli.
5. Günlük kullanım için en çok yapılan işlemler ilk ekranda olmalı.

### UX anti-patterns to avoid

- çok fazla ayrı menü maddesi
- aynı kaydı farklı sayfalardan yönetmek
- kullanıcıyı “önce şunu finalize et” diye kilitlemek
- finans terminolojisini operasyon kullanıcısına ham göstermek

## 15. Gap List Between Current State And Target State

### High priority gaps

1. Ürün dili event merkezli.
2. Gün ana entity değil.
3. Rezervasyon akışı fazla katı.
4. Şirket gideri, stok, personel ve kasa tek iş akışında birleşmiyor.
5. Raporlar mevcut ama operasyon giriş ekranlarıyla aynı dili konuşmuyor.

### Medium priority gaps

1. Kategori ağacı müşteri diline göre yeniden düzenlenmeli.
2. Günlük personel vardiya kavramı eksik.
3. Rezervasyon kanalı / kaynağı modeli eksik.
4. Gün sonu ekranı Excel mantığına göre daha güçlü toplanmalı.

## 16. Delivery Roadmap

## Phase 0 - Alignment

Amaç:
Önce yanlış ürünü geliştirmeyi bırakmak.

Çıktılar:

- ürün vizyonu onayı
- yeni menü yapısı
- domain haritası
- Excel-to-screen eşleme tablosu

## Phase 1 - Foundation Refactor

Amaç:
Sistemi günlük operasyon mantığına geçirmek.

Yapılacaklar:

- `BusinessDay` kavramını tanımla
- transaction source/context alanlarını netleştir
- kategori yapısını yeniden düzenle
- rezervasyon akışındaki finalize bağımlılığını kaldır

## Phase 2 - Main Operations Screen

Amaç:
`Bugün` ekranını sistemin gerçek merkezi yapmak.

Yapılacaklar:

- gün özeti
- hızlı gelir ekleme
- hızlı kasa çıkışı
- personel blokları
- stok/fire blokları
- günlük teslimat ve kapanış

## Phase 3 - Reservation Ledger

Amaç:
Rezervasyonları günlük operasyonun doğal parçası haline getirmek.

Yapılacaklar:

- rezervasyon defteri görünümü
- telefon / otomatik rezervasyon ayrımı
- banka kaporası akışı
- günlük rezervasyon listesi
- durum yönetimi

## Phase 4 - Unified Costing

Amaç:
Personel, stok ve giderleri aynı maliyet dili altında toplamak.

Yapılacaklar:

- sabit/ek personel günlük atama
- stok tüketim/fire günlük giriş
- bu kayıtların otomatik finansa bağlanması

## Phase 5 - Reports Matching Excel

Amaç:
Müşterinin alışık olduğu rapor dilini sistemde üretmek.

Yapılacaklar:

- gün sonu raporu
- organizasyon bazlı değerlendirme
- genel toplam
- servis hakediş tablosu
- kasa nakit çıkışları raporu

## 17. Suggested Sprint Plan

## Sprint 1

- yeni bilgi mimarisi
- yeni menü tasarımı
- ekran ağacı
- rezervasyon akışı kararı
- kategori sözlüğü

## Sprint 2

- backend domain refactor
- reservation flow düzenleme
- transaction source/context alanları
- business day model taslağı

## Sprint 3

- `Bugün` ekranı V1
- hızlı gelir/gider girişleri
- günlük kapanış akışı

## Sprint 4

- rezervasyon defteri V1
- kapora ve banka ödeme akışı
- günlük rezervasyon operasyonu

## Sprint 5

- personel vardiya + hakediş
- stok/fire günlük akışı
- kişi başı tüketim görünümü

## Sprint 6

- Excel uyumlu raporlar
- operasyon raporu sadeleştirme
- kullanıcı testleri

## 18. Recommended Immediate Next Step

Doğrudan yeni feature eklemeye devam etmek riskli.
Önce şu üç iş yapılmalı:

1. yeni menü ve ekran ağacını çizmek
2. rezervasyon-finalization bağımlılığını kaldırmak
3. `Bugün` ekranını yeni ana operasyon ekranı olarak tasarlamak

## 19. Decision

Bu projenin bundan sonraki ana kararı şu olmalı:

`Sistem event-first değil, business-day-first ilerlemeli.`

Etkinlik modülü korunmalı, fakat ana omurga artık:

- gün
- rezervasyon
- finans hareketi
- personel
- stok

üzerinden kurulmalı.
