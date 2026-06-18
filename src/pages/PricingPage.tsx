import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { eventApi } from "../api/eventApi";
import { pricingApi } from "../api/pricingApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type { TicketPriceSuggestion } from "../types/pricing";
import { formatMoney } from "../utils";

export function PricingPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const [event, setEvent] = useState<EventItem | null>(null);
  const [suggestions, setSuggestions] = useState<TicketPriceSuggestion[]>([]);
  const [finalTicketPrice, setFinalTicketPrice] = useState<number>(0);
  const [error, setError] = useState("");

  const load = async () => {
    const [eventRes, suggestionRes] = await Promise.all([eventApi.detail(id), pricingApi.listSuggestions(id)]);
    const eventData = (eventRes.data as ApiResponse<EventItem>).data;
    setEvent(eventData);
    setFinalTicketPrice(Number(eventData.finalTicketPrice || 0));
    setSuggestions((suggestionRes.data as ApiResponse<TicketPriceSuggestion[]>).data);
  };

  useEffect(() => { load().catch((err) => setError(resolveApiError(err))); }, [id]);

  const createSuggestion = async () => { setError(""); try { await pricingApi.createSuggestion(id); await load(); } catch (err) { setError(resolveApiError(err)); } };
  const updateFinalPrice = async (e: FormEvent) => { e.preventDefault(); setError(""); try { await pricingApi.updateFinalTicketPrice(id, finalTicketPrice); await load(); } catch (err) { setError(resolveApiError(err)); } };

  const latest = suggestions[0];

  return (
    <div className="page-stack">
      <div className="page-heading"><div><div className="eyebrow">Bilet Fiyatı</div><h2 className="page-title">Fiyat önerisi ve nihai karar</h2><p className="page-subtitle">Sistem maliyet ve hedef kar oranını kullanarak öneri üretir; son fiyat kullanıcı tarafından kaydedilir.</p></div><Link to={`/events/${id}`} className="btn-secondary">Etkinlik detayına dön</Link></div>
      {error && <p className="error-box">{error}</p>}
      {(!event?.consumptionFinalized || !event?.costFinalized) && <p className="error-box">Bilet fiyatı kilitli. Önce tüketim planını maliyete aktarın, ardından maliyetleri finalize edin.</p>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3"><Metric title="Hedef kar" value={`%${event?.targetProfitMargin ?? 0}`} /><Metric title="Son öneri" value={formatMoney(event?.suggestedTicketPrice)} /><Metric title="Nihai fiyat" value={formatMoney(event?.finalTicketPrice)} /></div>
      <section className="section-card"><div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_360px]"><div><h3 className="text-xl font-black">Öneri üret</h3><p className="mt-2 text-sm leading-6 text-slate-500">Toplam tahmini maliyet + hedef kar oranı / beklenen kişi sayısı formülüyle yeni öneri oluşturulur ve geçmişe kaydedilir.</p>{latest && <div className="mt-4 rounded-3xl bg-amber-50 p-5"><div className="field-label">Son hesap</div><div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3"><Metric title="Maliyet" value={formatMoney(latest.totalEstimatedCost)} /><Metric title="Hedef gelir" value={formatMoney(latest.targetRevenue)} /><Metric title="Öneri" value={formatMoney(latest.suggestedTicketPrice)} /></div></div>}</div><button onClick={createSuggestion} className="btn-primary self-center" disabled={!event?.consumptionFinalized || !event?.costFinalized}>Fiyat önerisi üret</button></div></section>
      <section className="section-card"><h3 className="mb-4 text-xl font-black">Nihai bilet fiyatı</h3><form onSubmit={updateFinalPrice} className="flex flex-col gap-3 md:flex-row"><input className="input-field md:max-w-xs" type="number" value={finalTicketPrice} onChange={(e) => setFinalTicketPrice(Number(e.target.value))} required disabled={!event?.consumptionFinalized || !event?.costFinalized} /><button className="btn-success" disabled={!event?.consumptionFinalized || !event?.costFinalized}>Nihai fiyatı kaydet ve rezervasyonu aç</button></form></section>
      <section className="section-card"><h3 className="mb-4 text-xl font-black">Öneri geçmişi</h3>{suggestions.length === 0 ? <div className="empty-state">Henüz fiyat önerisi oluşturulmadı.</div> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Oluşturma</th><th>Toplam maliyet</th><th>Hedef gelir</th><th>Beklenen kişi</th><th>Önerilen fiyat</th></tr></thead><tbody>{suggestions.map((s) => <tr key={s.id}><td>{s.createdAt}</td><td>{formatMoney(s.totalEstimatedCost)}</td><td>{formatMoney(s.targetRevenue)}</td><td>{s.expectedGuestCount}</td><td className="font-black">{formatMoney(s.suggestedTicketPrice)}</td></tr>)}</tbody></table></div>}</section>
    </div>
  );
}
function Metric({ title, value }: { title: string; value: string | number }) { return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>; }
