import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../api/authApi";
import { useAuthStore } from "../store/authStore";
import type { ApiResponse } from "../types/api";
import type { LoginPayload } from "../types/auth";
import { resolveApiError } from "../types/api";

export function LoginPage() {
  const navigate = useNavigate();
  const setUser = useAuthStore((s) => s.setUser);
  const setChecked = useAuthStore((s) => s.setChecked);
  const [email, setEmail] = useState("admin@dada.com");
  const [password, setPassword] = useState("123456");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await authApi.login({ email, password });
      const payload = (response.data as ApiResponse<LoginPayload>).data;
      setUser(payload.user);
      setChecked(true);
      navigate("/");
    } catch (err) {
      setError(resolveApiError(err, "Giriş başarısız"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_20%_15%,rgba(217,119,6,0.24),transparent_28rem),linear-gradient(135deg,#1f2937_0%,#2b2118_55%,#8a4f20_100%)] p-4 text-white">
      <div className="mx-auto grid min-h-[calc(100vh-2rem)] max-w-6xl items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-6">
          <div className="inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.24em] text-amber-200">
            Etkinlik Operasyon Sistemi
          </div>
          <h1 className="max-w-3xl text-4xl font-black leading-tight md:text-6xl">
            Rezervasyon, kapora ve karlılık hesabı tek panelde.
          </h1>
          <p className="max-w-2xl text-lg leading-8 text-stone-200">
            Dada benzeri salon operasyonlarında etkinlik öncesi planlama, bilet fiyatı önerisi ve kapanış karlılığı için hızlı MVP ekranları.
          </p>
          <div className="grid max-w-3xl grid-cols-1 gap-3 md:grid-cols-3">
            {[
              ["Kapora", "Ödemelerle otomatik durum"],
              ["Maliyet", "Kalem bazlı hesaplama"],
              ["Rapor", "Tahmini / gerçek farkı"]
            ].map(([title, text]) => (
              <div key={title} className="rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur">
                <div className="text-lg font-black">{title}</div>
                <div className="mt-1 text-sm text-stone-200">{text}</div>
              </div>
            ))}
          </div>
        </section>

        <form onSubmit={submit} className="rounded-[2rem] border border-white/20 bg-white p-7 text-slate-900 shadow-2xl shadow-black/25">
          <div className="eyebrow">Güvenli Giriş</div>
          <h2 className="mt-2 text-3xl font-black">Yönetim paneli</h2>
          <p className="mt-2 text-sm text-slate-500">Varsayılan demo kullanıcısı hazır girilmiştir.</p>

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="field-label">E-posta</span>
              <input className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
            </label>
            <label className="block">
              <span className="field-label">Şifre</span>
              <input className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} type="password" required />
            </label>
          </div>

          {error && <p className="error-box mt-4">{error}</p>}

          <button disabled={loading} className="btn-primary mt-6 w-full">
            {loading ? "Giriş yapılıyor..." : "Giriş yap"}
          </button>
        </form>
      </div>
    </div>
  );
}
