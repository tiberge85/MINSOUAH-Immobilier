import { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import Badge from '../components/ui/Badge';
import Icon from '../components/Icon';
import TenantDocuments from '../components/TenantDocuments';
import { openEDLReport } from '../lib/inspectionReport';
import { buildReceiptHTML } from '../lib/quittanceReport';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { buildCertificate, certificateHTML } from '../lib/certificate';
import { AWARD_BY_KEY } from '../lib/recognition';

const WS_TP = import.meta.env.VITE_FIREBASE_WORKSPACE || 'minsouah';
const AWARD_THEME = { EXCELLENCE: '#b8860b', EXEMPLAIRE: '#1d4ed8', REGULIER: '#15803d', PARTENAIRE: '#7c3aed', FIDELE: '#0f766e' };

const fmt = (n) => Number(n || 0).toLocaleString('fr-CI') + ' FCFA';

function phoneForWA(raw) {
  const d = (raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('225')) return d;
  return '225' + (d.startsWith('0') ? d.slice(1) : d);
}

const MOBILE_MONEY = [
  { id: 'orange', name: 'Orange Money', color: 'bg-orange-500', textColor: 'text-white', icon: 'smartphone' },
  { id: 'mtn', name: 'MTN MoMo', color: 'bg-yellow-400', textColor: 'text-yellow-900', icon: 'smartphone' },
  { id: 'wave', name: 'Wave', color: 'bg-sky-500', textColor: 'text-white', icon: 'waves' },
  { id: 'moov', name: 'Moov Money', color: 'bg-blue-700', textColor: 'text-white', icon: 'smartphone' },
];

function PaymentModal({ contract, payConfig = {}, onClose, onSuccess }) {
  const [step, setStep] = useState(1);
  const [operator, setOperator] = useState(null);
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [txRef] = useState(() => 'TXN' + Date.now());
  const hasPispi = !!(payConfig?.pispiQr || payConfig?.pispiAlias);

  const simulate = () => {
    if (!operator || !phone.trim()) return;
    setLoading(true);
    setTimeout(() => { setLoading(false); setStep(3); }, 2200);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[200] flex items-end md:items-center justify-center p-0 md:p-4">
      <div className="bg-surface-container-lowest w-full md:max-w-md rounded-t-3xl md:rounded-2xl shadow-modal overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/20">
          <h3 className="font-h3 text-h3 text-on-surface font-bold">
            {step === 1 ? 'Choisir l\'opérateur' : step === 2 ? 'Confirmer le paiement' : 'Paiement réussi'}
          </h3>
          <button onClick={onClose} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-container-high text-on-surface-variant">
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="px-6 py-5">
          {step === 1 && (
            <>
              {/* ── Paiement PI-SPI (QR + alias configurés par l'agence) ── */}
              {hasPispi && (
                <div className="mb-5 bg-gradient-to-br from-primary/5 to-tertiary/5 border border-primary/20 rounded-2xl p-4">
                  <p className="font-bold text-on-surface flex items-center gap-2 mb-1">
                    <Icon name="qr_code_2" size={18} className="text-primary" /> Payer via PI-SPI
                  </p>
                  <p className="text-label-sm text-on-surface-variant mb-3">
                    Scannez le QR code ou copiez l'alias dans l'appli PI-SPI pour régler {fmt(contract?.rent)}, puis confirmez ci-dessous.
                  </p>
                  {payConfig.pispiQr && (
                    <img src={payConfig.pispiQr} alt="QR PI-SPI" className="w-44 h-44 mx-auto rounded-xl bg-white p-2 object-contain border border-outline-variant/20" />
                  )}
                  {payConfig.pispiAlias && (
                    <div className="flex items-center gap-2 mt-3 bg-surface-container rounded-xl px-3 py-2">
                      <span className="font-mono text-xs text-on-surface break-all flex-1">{payConfig.pispiAlias}</span>
                      <button
                        onClick={() => { try { navigator.clipboard?.writeText(payConfig.pispiAlias); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } }}
                        className="flex items-center gap-1 text-primary text-label-sm font-semibold flex-shrink-0"
                      >
                        <Icon name={copied ? 'check_circle' : 'content_copy'} size={16} /> {copied ? 'Copié' : 'Copier'}
                      </button>
                    </div>
                  )}
                  <button onClick={() => setStep(3)} className="w-full mt-3 py-3 rounded-2xl bg-primary text-on-primary font-bold">
                    J'ai effectué le paiement
                  </button>
                  <p className="text-[11px] text-on-surface-variant text-center mt-2">L'agence confirmera la réception de votre paiement.</p>
                </div>
              )}

              <p className="text-body-sm text-on-surface-variant mb-4">{hasPispi ? 'Ou par Mobile Money' : 'Sélectionnez votre opérateur Mobile Money'}</p>
              <div className="grid grid-cols-2 gap-3 mb-5">
                {MOBILE_MONEY.map(op => (
                  <button
                    key={op.id}
                    onClick={() => setOperator(op)}
                    className={`p-4 rounded-2xl border-2 transition-all flex flex-col items-center gap-2 ${
                      operator?.id === op.id
                        ? 'border-primary bg-primary/5'
                        : 'border-outline-variant/30 hover:border-primary/40'
                    }`}
                  >
                    <div className={`w-12 h-12 ${op.color} rounded-full flex items-center justify-center`}>
                      <Icon name={op.icon} size={22} className={op.textColor} />
                    </div>
                    <span className="text-label-sm font-bold text-on-surface">{op.name}</span>
                  </button>
                ))}
              </div>
              <div className="bg-surface-container rounded-xl p-4 mb-5">
                <div className="flex justify-between text-body-sm mb-1">
                  <span className="text-on-surface-variant">Loyer</span>
                  <span className="text-on-surface font-bold">{fmt(contract?.rent)}</span>
                </div>
                <div className="flex justify-between text-body-sm">
                  <span className="text-on-surface-variant">Référence</span>
                  <span className="text-on-surface font-mono text-xs">{txRef}</span>
                </div>
              </div>
              <button
                onClick={() => operator && setStep(2)}
                disabled={!operator}
                className={`w-full py-3.5 rounded-2xl font-bold text-label-md transition-all ${
                  operator ? 'bg-primary text-on-primary hover:opacity-90' : 'bg-surface-container text-on-surface-variant cursor-not-allowed'
                }`}
              >
                Continuer
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div className={`w-16 h-16 ${operator.color} rounded-full flex items-center justify-center mx-auto mb-4`}>
                <Icon name={operator.icon} size={28} className={operator.textColor} />
              </div>
              <p className="text-center font-bold text-on-surface mb-1">{operator.name}</p>
              <p className="text-center text-label-sm text-on-surface-variant mb-5">Entrez votre numéro {operator.name}</p>
              <input
                type="tel"
                placeholder="+225 07 XX XX XX XX"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                className="w-full border border-outline-variant rounded-xl px-4 py-3 text-body-md focus:outline-none focus:ring-2 focus:ring-primary bg-surface-container text-on-surface mb-4"
              />
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 mb-5">
                <p className="text-label-sm text-on-surface-variant mb-2">Récapitulatif</p>
                <div className="flex justify-between font-bold text-on-surface">
                  <span>{contract?.propertyName}</span>
                  <span className="text-primary">{fmt(contract?.rent)}</span>
                </div>
                <p className="text-label-sm text-on-surface-variant mt-1">via {operator.name}</p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setStep(1)} className="flex-1 py-3 rounded-2xl border border-outline-variant text-on-surface font-bold">
                  Retour
                </button>
                <button
                  onClick={simulate}
                  disabled={loading || !phone.trim()}
                  className="flex-1 py-3 rounded-2xl bg-primary text-on-primary font-bold disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <><div className="w-4 h-4 border-2 border-on-primary/30 border-t-on-primary rounded-full animate-spin" />Traitement...</>
                  ) : 'Confirmer'}
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <div className="text-center py-4">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Icon name="check_circle" size={40} className="text-green-600" filled />
              </div>
              <h4 className="font-h2 text-h2 font-bold text-on-surface mb-2">Paiement Confirmé</h4>
              <p className="text-body-sm text-on-surface-variant mb-1">
                {fmt(contract?.rent)} payé via {operator?.name || 'PI-SPI'}
              </p>
              <p className="text-label-sm text-on-surface-variant font-mono bg-surface-container rounded-lg px-3 py-1.5 inline-block mb-5">
                Réf: {txRef}
              </p>
              <button
                onClick={onSuccess}
                className="w-full py-3.5 rounded-2xl bg-primary text-on-primary font-bold"
              >
                Fermer
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NewTicketModal({ tenant, contract, onClose, onSave }) {
  const [form, setForm] = useState({ title: '', description: '', priority: 'Moyen', category: 'Plomberie', photos: [] });
  const [photoBusy, setPhotoBusy] = useState(false);
  const categories = ['Plomberie', 'Électricité', 'Climatisation', 'Menuiserie', 'Peinture', 'Autre'];
  const priorities = ['Faible', 'Moyen', 'Urgent'];
  const MAX_PHOTOS = 3;

  // Compresse chaque photo (max ~1000px, JPEG qualité 0.6) pour tenir dans le
  // document Firestore (limite 1 Mo). On en garde 3 au maximum.
  const addPhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setPhotoBusy(true);
    try {
      const room = MAX_PHOTOS - form.photos.length;
      for (const file of files.slice(0, Math.max(0, room))) {
        if (!file.type.startsWith('image/')) continue;
        const dataUrl = await new Promise((res, rej) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
              const MAX = 1000;
              const ratio = Math.min(MAX / img.width, MAX / img.height, 1);
              const canvas = document.createElement('canvas');
              canvas.width = Math.round(img.width * ratio);
              canvas.height = Math.round(img.height * ratio);
              canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
              res(canvas.toDataURL('image/jpeg', 0.6));
            };
            img.onerror = rej;
            img.src = ev.target.result;
          };
          reader.onerror = rej;
          reader.readAsDataURL(file);
        });
        setForm(f => ({ ...f, photos: [...f.photos, dataUrl].slice(0, MAX_PHOTOS) }));
      }
    } catch { /* ignore */ }
    finally { setPhotoBusy(false); e.target.value = ''; }
  };

  const save = () => {
    if (!form.title.trim()) return;
    onSave({
      id: 'TKT-' + Date.now(),
      title: form.title,
      description: form.description,
      priority: form.priority,
      category: form.category,
      status: 'En attente',
      property: contract?.propertyName || tenant?.property || '',
      unit: '',
      // tenantId est OBLIGATOIRE : les règles n'autorisent la création par un
      // locataire que si ticket.tenantId == son personId. Sans ce champ, la
      // demande de maintenance était refusée et n'arrivait jamais au gérant.
      tenantId: tenant?.id,
      photos: form.photos,
      reportedBy: tenant?.name || '',
      reportedAt: new Date().toLocaleDateString('fr-FR'),
      assignedTo: '',
      estimatedCost: 0,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[200] flex items-end md:items-center justify-center p-0 md:p-4">
      <div className="bg-surface-container-lowest w-full md:max-w-md rounded-t-3xl md:rounded-2xl shadow-modal overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/20 sticky top-0 bg-surface-container-lowest">
          <h3 className="font-h3 text-h3 font-bold text-on-surface">Nouveau Ticket</h3>
          <button onClick={onClose} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-container-high text-on-surface-variant">
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="px-6 py-5 flex flex-col gap-4">
          <div>
            <label className="text-label-sm text-on-surface-variant mb-1 block">Titre du problème *</label>
            <input
              type="text"
              placeholder="Ex: Fuite d'eau dans la cuisine"
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              className="w-full border border-outline-variant rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary bg-surface-container text-on-surface"
            />
          </div>
          <div>
            <label className="text-label-sm text-on-surface-variant mb-1 block">Description</label>
            <textarea
              rows={3}
              placeholder="Décrivez le problème en détail..."
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              className="w-full border border-outline-variant rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary bg-surface-container text-on-surface resize-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-label-sm text-on-surface-variant mb-1 block">Catégorie</label>
              <select
                value={form.category}
                onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                className="w-full border border-outline-variant rounded-xl px-3 py-3 focus:outline-none focus:ring-2 focus:ring-primary bg-surface-container text-on-surface"
              >
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-label-sm text-on-surface-variant mb-1 block">Priorité</label>
              <select
                value={form.priority}
                onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                className="w-full border border-outline-variant rounded-xl px-3 py-3 focus:outline-none focus:ring-2 focus:ring-primary bg-surface-container text-on-surface"
              >
                {priorities.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          {/* Photos du problème */}
          <div>
            <label className="text-label-sm text-on-surface-variant mb-1 block">Photos ({form.photos.length}/{MAX_PHOTOS})</label>
            <div className="flex flex-wrap gap-2">
              {form.photos.map((src, i) => (
                <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden border border-outline-variant/30">
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button
                    onClick={() => setForm(f => ({ ...f, photos: f.photos.filter((_, j) => j !== i) }))}
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center"
                  >
                    <Icon name="close" size={13} />
                  </button>
                </div>
              ))}
              {form.photos.length < MAX_PHOTOS && (
                <label className="w-20 h-20 rounded-xl border-2 border-dashed border-outline-variant/50 flex flex-col items-center justify-center text-on-surface-variant cursor-pointer hover:bg-surface-container transition-colors">
                  <Icon name={photoBusy ? 'progress_activity' : 'add'} size={22} className={photoBusy ? 'animate-spin' : ''} />
                  <span className="text-[10px] mt-0.5">{photoBusy ? '…' : 'Ajouter'}</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={addPhotos} disabled={photoBusy} />
                </label>
              )}
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 py-3 rounded-2xl border border-outline-variant text-on-surface font-bold">
              Annuler
            </button>
            <button onClick={save} disabled={!form.title.trim() || photoBusy} className="flex-1 py-3 rounded-2xl bg-primary text-on-primary font-bold disabled:opacity-50">
              Envoyer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function QuittanceRow({ payment, onDownload }) {
  const isPaid = payment.status === 'Payé';
  return (
    <div className="flex items-center justify-between py-3 px-md border-b border-outline-variant/10 last:border-0">
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${isPaid ? 'bg-green-100' : 'bg-error/10'}`}>
          <Icon name={isPaid ? 'receipt_long' : 'warning'} size={18} className={isPaid ? 'text-green-700' : 'text-error'} />
        </div>
        <div>
          <p className="text-label-md font-bold text-on-surface">{payment.month}</p>
          <p className="text-body-sm text-on-surface-variant">{fmt(payment.amount)}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className={`text-label-sm px-2 py-0.5 rounded-full ${isPaid ? 'bg-green-100 text-green-700' : 'bg-error/10 text-error'}`}>
          {payment.status}
        </span>
        {isPaid && (
          <button
            onClick={() => onDownload(payment)}
            className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center hover:bg-primary/20 text-primary transition-colors"
            title="Télécharger la quittance"
          >
            <Icon name="download" size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function TenantPortal() {
  const { state, dispatch } = useApp();
  const {
    tenants = [],
    contracts = [],
    payments = [],
    tickets = [],
    orgSettings,
    conversations = [],
    currentUser,
    inspections = [],
    paymentConfig = {},
  } = state;
  const navigate = useNavigate();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);
  const [selectedContractId, setSelectedContractId] = useState(null); // bien sélectionné (multi-biens)
  const [portalSearch, setPortalSearch] = useState('');
  const [activeTab, setActiveTab] = useState('home');
  const [showPayModal, setShowPayModal] = useState(false);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [msgText, setMsgText] = useState('');

  // Auto-select when a TENANT user opens their own portal
  useEffect(() => {
    if (currentUser?.role === 'TENANT' && currentUser?.personId) {
      setSelectedId(currentUser.personId);
    }
  }, [currentUser?.role, currentUser?.personId]);

  /* ── Distinctions (Minsouah Reconnaissance) ── */
  const [awards, setAwards] = useState([]);
  const [showAwards, setShowAwards] = useState(false);
  const [awardMsg, setAwardMsg] = useState('');
  useEffect(() => {
    if (!selectedId) { setAwards([]); return; }
    const q = query(collection(db, 'workspaces', WS_TP, 'tenantAwards'), where('tenantId', '==', String(selectedId)));
    const unsub = onSnapshot(q, (snap) => {
      setAwards(snap.docs.map(d => ({ id: d.id, ...d.data() }))
        .filter(a => a.status === 'publiee' || a.status === 'validee')
        .sort((a, b) => (b.year || 0) - (a.year || 0)));
    }, () => setAwards([]));
    return unsub;
  }, [selectedId]);

  const awardsByYear = useMemo(() => {
    const m = {};
    awards.forEach(a => { (m[a.year] = m[a.year] || []).push(a); });
    return Object.entries(m).sort((a, b) => Number(b[0]) - Number(a[0]));
  }, [awards]);

  const awardBaseUrl = (typeof window !== 'undefined') ? (window.location.origin + window.location.pathname) : '';
  async function viewAwardPDF(a) {
    // Fenêtre ouverte IMMÉDIATEMENT au clic (geste utilisateur) → non bloquée.
    const win = window.open('', '_blank', 'width=1150,height=820');
    try {
      const { svg } = await buildCertificate(a, orgSettings || {}, awardBaseUrl);
      if (win) {
        win.document.write(certificateHTML(svg, `Certificat ${a.tenantName}`)); win.document.close();
      } else {
        // Fenêtre bloquée malgré tout : on télécharge le certificat en image.
        const b = await makeAwardPng(a);
        const u = URL.createObjectURL(b); const el = document.createElement('a'); el.href = u; el.download = `Certificat_${a.year}.png`; el.click(); setTimeout(() => URL.revokeObjectURL(u), 1500);
        setAwardMsg('Fenêtre bloquée par le navigateur : certificat téléchargé en image.'); setTimeout(() => setAwardMsg(''), 6000);
      }
    } catch (e) { if (win) win.close(); setAwardMsg('Erreur : ' + (e?.message || e)); }
  }
  async function makeAwardPng(a) {
    const { svg } = await buildCertificate(a, orgSettings || {}, awardBaseUrl);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const scale = 2, canvas = document.createElement('canvas'); canvas.width = 1123 * scale; canvas.height = 794 * scale;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height); URL.revokeObjectURL(url);
    return await new Promise(res => canvas.toBlob(res, 'image/png'));
  }
  async function shareAward(a) {
    try {
      const b = await makeAwardPng(a);
      const file = new File([b], `Certificat_${a.year}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Mon certificat Minsouah', text: `${a.label} — Minsouah ${a.year}` });
      } else {
        const u = URL.createObjectURL(b); const el = document.createElement('a'); el.href = u; el.download = `Mon_certificat_${a.year}.png`; el.click(); setTimeout(() => URL.revokeObjectURL(u), 1500);
        setAwardMsg('Image téléchargée — vous pouvez l\'envoyer via WhatsApp.'); setTimeout(() => setAwardMsg(''), 5000);
      }
    } catch (e) { if (e?.name !== 'AbortError') setAwardMsg('Partage impossible : ' + (e?.message || e)); }
  }

  // Comparaison ROBUSTE : selectedId vient de currentUser.personId (souvent une
  // chaîne) alors que t.id peut être un nombre en base → un === strict échouait
  // (5 === "5" est faux), tenant restait undefined et le portail plantait sur
  // tenant.avatar. On compare en chaîne des deux côtés.
  const tenant = tenants.find(t => String(t.id) === String(selectedId));
  const tenantName = tenant ? (tenant.name || `${tenant.firstName || ''} ${tenant.lastName || ''}`.trim()) : '';

  // Égalité d'identifiant ROBUSTE au type : en base, tenantId/contractId sont
  // tantôt des nombres, tantôt des chaînes. Un === strict (5 === "5" → faux)
  // faisait échouer la liaison contrat/paiements → Accueil vide (« Aucun contrat
  // actif »). On compare toujours en chaîne, en ignorant les valeurs nulles.
  const idEq = (a, b) => a != null && b != null && String(a) === String(b);

  // TOUS les baux du locataire (il peut louer PLUSIEURS biens). On met les baux
  // actifs en premier. Le portail affiche un sélecteur quand il y en a plusieurs.
  const tenantContracts = useMemo(() => {
    if (!tenant) return [];
    return contracts
      .filter(c => idEq(c.tenantId, tenant.id) || c.tenant === tenantName || c.tenant === tenant.name || idEq(c.portalTenantId, tenant.id))
      .sort((a, b) => {
        const av = (a.status === 'Actif' || a.status === 'Expirant') ? 0 : 1;
        const bv = (b.status === 'Actif' || b.status === 'Expirant') ? 0 : 1;
        return av - bv;
      });
  }, [tenant, contracts, tenantName]);
  const multiBien = tenantContracts.length > 1;

  const contract = useMemo(() => {
    if (!tenantContracts.length) return null;
    return tenantContracts.find(c => String(c.id) === String(selectedContractId)) || tenantContracts[0];
  }, [tenantContracts, selectedContractId]);

  const tenantPayments = useMemo(() =>
    payments.filter(p => {
      // Plusieurs biens : on isole les paiements du bien SÉLECTIONNÉ (par bail ou
      // par nom de propriété). Un seul bien : on garde la correspondance large.
      if (multiBien) {
        return (contract && idEq(p.contractId, contract.id)) ||
          (contract?.propertyName && p.propertyName && p.propertyName === contract.propertyName);
      }
      return (contract && idEq(p.contractId, contract.id)) ||
        (tenant && idEq(p.tenantId, tenant.id)) ||
        (p.tenantName && tenantName && p.tenantName.toLowerCase().trim() === tenantName.toLowerCase().trim()) ||
        (p.tenantName && tenant?.name && p.tenantName.toLowerCase().trim() === tenant.name.toLowerCase().trim());
    }).sort((a, b) => Number(b.id) - Number(a.id)),
    [contract, payments, tenantName, tenant, multiBien]
  );

  const tenantTickets = useMemo(() =>
    tenant
      ? tickets.filter(t =>
          idEq(t.tenantId, tenant.id) ||
          t.property === (contract?.propertyName || tenant.property) ||
          t.reportedBy === tenantName
        )
      : [],
    [tenant, tickets, contract, tenantName]
  );

  const paidPayments = tenantPayments.filter(p => p.status === 'Payé');
  const unpaidPayments = tenantPayments.filter(p => p.status !== 'Payé');
  const totalPaid = paidPayments.reduce((s, p) => s + (p.amount || 0), 0);

  // ── Arriérés & pénalités de retard ──────────────────────────────────────
  // Règle agence : le loyer doit être réglé avant le 10 du mois. Passé le 10 sans
  // paiement → pénalité de 10% du loyer pour ce mois. Les pénalités se CUMULENT
  // mois après mois tant que l'arriéré n'est pas réglé.
  // Jour limite de paiement et taux de pénalité — configurables par l'agence
  // (Réglages → Paiement), valeurs par défaut 10 et 10%.
  const PENALTY_DAY = (Number(paymentConfig?.penaltyDay) >= 1 && Number(paymentConfig?.penaltyDay) <= 28) ? Number(paymentConfig.penaltyDay) : 10;
  const PENALTY_RATE = Number(paymentConfig?.penaltyRate) > 0 ? Number(paymentConfig.penaltyRate) / 100 : 0.10;
  const PENALTY_PCT = Math.round(PENALTY_RATE * 100);
  const MONTHS_FR_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const parseMonthLabel = (label) => {
    const parts = String(label || '').trim().toLowerCase().split(/\s+/);
    const mi = MONTHS_FR_L.indexOf(parts[0]);
    const yr = parseInt(parts[1], 10);
    return (mi < 0 || !yr) ? null : { monthIndex: mi, year: yr, key: yr * 12 + mi };
  };
  const penaltyFor = (p) => {
    if (!p || p.status === 'Payé' || p.status === 'Annulé') return 0;
    if (p.penaltyAmount != null && p.penaltyAmount > 0) return p.penaltyAmount; // pénalité déjà fixée par l'agence
    const m = parseMonthLabel(p.month);
    if (!m) return 0;
    const deadline = new Date(m.year, m.monthIndex, PENALTY_DAY, 23, 59, 59);
    if (new Date() <= deadline) return 0; // encore dans les délais (jusqu'au 10 inclus)
    const base = p.amount || p.baseAmount || contract?.rent || 0;
    return Math.round(base * PENALTY_RATE);
  };
  const arrears = useMemo(() =>
    unpaidPayments
      .map(p => ({ ...p, _penalty: penaltyFor(p), _mk: parseMonthLabel(p.month)?.key ?? 0 }))
      .sort((a, b) => a._mk - b._mk),
    [unpaidPayments] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const totalArrears = arrears.reduce((s, p) => s + (p.amount || 0), 0);
  const totalPenalties = arrears.reduce((s, p) => s + (p._penalty || 0), 0);
  const totalDue = totalArrears + totalPenalties;
  const penaltyCount = arrears.filter(p => p._penalty > 0).length;

  const nextDueDate = contract?.endDate || '—';
  const nextRentAmount = contract?.rent || 0;

  const handlePaySuccess = () => {
    setShowPayModal(false);
    if (contract) {
      const unpaid = tenantPayments.find(p => p.status === 'Impayé' || p.status === 'En retard');
      if (unpaid) {
        dispatch({ type: 'MARK_PAYMENT_PAID', payload: unpaid.id });
      }
    }
    toast('Paiement enregistré avec succès !', 'success');
  };

  const handleTicketSave = (ticket) => {
    dispatch({ type: 'ADD_TICKET', payload: ticket });
    toast('Ticket de maintenance créé !', 'success');
  };

  // Brouillons de saisie (disponibilité / avis) par ticket.
  const [ticketDraft, setTicketDraft] = useState({});
  const setDraft = (id, field, value) =>
    setTicketDraft(d => ({ ...d, [id]: { ...(d[id] || {}), [field]: value } }));
  // Le locataire ne modifie QUE sa disponibilité ou son avis (règles Firestore) :
  // fusion ciblée des seuls champs concernés, sans écraser le reste du ticket.
  const updateMyTicket = (ticket, patch) => {
    dispatch({ type: 'UPDATE_TICKET_FIELDS', payload: { id: ticket.id, fields: { ...patch, updatedAt: new Date().toISOString() } } });
    toast('Transmis à la gestion', 'success');
  };

  const tenantConversation = useMemo(() =>
    conversations.find(c =>
      (c.tenantId != null && tenant?.id != null && String(c.tenantId) === String(tenant.id)) ||
      (c.contact?.personId != null && tenant?.id != null && String(c.contact.personId) === String(tenant.id)) ||
      c.contact?.name === tenantName
    ) || null,
    [conversations, tenant, tenantName]
  );

  const handleSendMessage = () => {
    if (!msgText.trim() || !tenant) return;
    const msg = {
      from: 'me',
      text: msgText.trim(),
      time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    };
    if (tenantConversation) {
      // markUnread : le gérant voit un compteur de nouveau message (badge Messagerie).
      dispatch({ type: 'SEND_MESSAGE', payload: { convId: tenantConversation.id, message: msg, markUnread: true } });
    } else {
      dispatch({
        type: 'ADD_CONVERSATION',
        payload: {
          id: 'conv-' + Date.now(),
          // tenantId au premier niveau : exigé par les règles (ownTenantCreate)
          // pour autoriser le locataire à créer la conversation, et utilisé par
          // son abonnement « mes conversations » (where tenantId == personId).
          tenantId: tenant.id,
          contact: {
            name: tenantName,
            role: 'Locataire',
            personId: tenant.id,
            initials: tenant.initials || tenantName[0]?.toUpperCase() || '?',
            color: tenant.color || 'bg-primary-container text-on-primary-container',
            online: false,
          },
          messages: [msg],
          unread: 1,
          lastMessage: msg.text,
          lastTime: msg.time,
        },
      });
    }
    setMsgText('');
  };

  const handleDownloadQuittance = (payment) => {
    const enriched = {
      ...payment,
      tenantName: payment.tenantName || tenantName,
      tenantEmail: payment.tenantEmail || tenant?.email || '',
      tenantPhone: payment.tenantPhone || tenant?.phone || '',
      propertyName: payment.propertyName || contract?.propertyName || tenant?.property || '—',
    };
    const html = buildReceiptHTML(enriched, orgSettings, payment.signatures || {});
    const win = window.open('', '_blank', 'width=820,height=700');
    if (win) { win.document.write(html); win.document.close(); }
    toast('Quittance générée !', 'success');
  };

  /* ─── Tenant selector ─────────────────────────────────────────── */
  if (!selectedId) {
    return (
      <div className="px-3 sm:px-6 md:px-margin pt-4 sm:pt-gutter pb-xl max-w-5xl mx-auto">
        <div className="flex items-center gap-md mb-lg">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-container border border-outline-variant text-on-surface-variant transition-colors"
          >
            <Icon name="arrow_back" size={18} />
          </button>
          <div>
            <h1 className="font-h2 text-h2 text-on-surface font-bold">Portail Locataires</h1>
            <p className="text-body-sm text-on-surface-variant">Sélectionnez un locataire pour accéder à son espace personnel</p>
          </div>
        </div>

        {tenants.length > 0 && (
          <div className="relative mb-md">
            <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="text"
              value={portalSearch}
              onChange={e => setPortalSearch(e.target.value)}
              placeholder="Rechercher un locataire, une propriété, un email…"
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-outline-variant/40 bg-surface-container focus:outline-none focus:ring-2 focus:ring-primary/40 text-on-surface text-sm"
            />
          </div>
        )}

        {tenants.length === 0 ? (
          <div className="text-center py-20 text-on-surface-variant">
            <Icon name="person_off" size={48} className="opacity-30 mb-sm" />
            <p className="font-bold">Aucun locataire enregistré</p>
          </div>
        ) : (() => {
          const q = portalSearch.toLowerCase().trim();
          const shownTenants = !q ? tenants : tenants.filter(t => {
            const tName = t.name || `${t.firstName || ''} ${t.lastName || ''}`.trim();
            return tName.toLowerCase().includes(q) ||
              (t.property || '').toLowerCase().includes(q) ||
              (t.email || '').toLowerCase().includes(q) ||
              (t.phone || '').toLowerCase().includes(q);
          });
          return shownTenants.length === 0 ? (
            <div className="text-center py-16 text-on-surface-variant">
              <Icon name="search_off" size={44} className="opacity-30 mb-sm" />
              <p className="font-bold">Aucun locataire pour « {portalSearch} »</p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-md">
            {shownTenants.map(t => {
              const tName = t.name || `${t.firstName || ''} ${t.lastName || ''}`.trim();
              const c = contracts.find(ct => ct.tenant === tName && ct.status === 'Actif');
              const unpaid = c ? payments.filter(p => p.contractId === c.id && p.status !== 'Payé').length : 0;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className="bg-surface-container-lowest rounded-xl p-md shadow-card border border-outline-variant/20 hover:border-primary/40 hover:shadow-modal transition-all text-left group"
                >
                  <div className="flex items-center gap-md mb-md">
                    {t.avatar
                      ? <img src={t.avatar} alt="" className="w-14 h-14 rounded-full object-cover flex-shrink-0" />
                      : <div className={`w-14 h-14 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0 ${t.color || 'bg-primary-container text-on-primary-container'}`}>{t.initials || tName[0]}</div>
                    }
                    <div>
                      <h3 className="font-label-md text-label-md text-on-surface font-bold">{tName}</h3>
                      <p className="text-body-sm text-on-surface-variant">{t.property || c?.propertyName || '—'}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <Badge label={t.status || 'Actif'} />
                    {unpaid > 0 && (
                      <span className="text-label-sm text-error flex items-center gap-1">
                        <Icon name="warning" size={13} />
                        {unpaid} impayé(s)
                      </span>
                    )}
                  </div>
                  <div className="mt-md pt-md border-t border-outline-variant/20 text-body-sm text-on-surface-variant truncate">
                    {t.email || '—'}
                  </div>
                </button>
              );
            })}
          </div>
          );
        })()}
      </div>
    );
  }

  /* ─── Filet de sécurité ───────────────────────────────────────────
     Un locataire est dirigé ici avec selectedId = son personId, mais sa
     fiche peut ne pas (encore) être dans `tenants` (requête self-read non
     revenue, ou id introuvable). Sans ce garde, le rendu plantait sur
     `tenant.avatar` (undefined is not an object). On affiche alors un écran
     propre plutôt qu'un crash — avec possibilité de recharger. */
  if (!tenant) {
    const isTenantUser = currentUser?.role === 'TENANT';
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6 max-w-md mx-auto">
        <Icon name="person_search" size={48} className="opacity-30 mb-3" />
        <h2 className="font-h3 text-h3 text-on-surface font-bold mb-2">Espace en préparation</h2>
        <p className="text-body-sm text-on-surface-variant mb-5">
          {isTenantUser
            ? "Vos informations se synchronisent. Si cet écran persiste, rechargez la page."
            : "Locataire introuvable. Revenez à la liste et réessayez."}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 bg-primary text-on-primary rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            <Icon name="refresh" size={16} /> Recharger
          </button>
          {!isTenantUser && (
            <button
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 border border-outline-variant text-on-surface-variant rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              <Icon name="arrow_back" size={16} /> Liste
            </button>
          )}
        </div>
      </div>
    );
  }

  /* ─── Tenant dashboard tabs ───────────────────────────────────── */
  const TABS = [
    { id: 'home', label: 'Accueil', icon: 'home' },
    { id: 'payments', label: 'Paiements', icon: 'payments' },
    { id: 'arrears', label: 'Arriérés', icon: 'account_balance_wallet' },
    { id: 'tickets', label: 'Maintenance', icon: 'engineering' },
    { id: 'edl', label: 'État lieux', icon: 'home_work' },
    { id: 'awards', label: 'Distinctions', icon: 'verified' },
    { id: 'docs', label: 'Documents', icon: 'folder' },
    { id: 'messages', label: 'Messages', icon: 'chat' },
  ];

  return (
    <div className="max-w-2xl mx-auto pb-xl">
      {showPayModal && (
        <PaymentModal
          contract={contract}
          payConfig={paymentConfig}
          onClose={() => setShowPayModal(false)}
          onSuccess={handlePaySuccess}
        />
      )}
      {showTicketModal && (
        <NewTicketModal
          tenant={tenant}
          contract={contract}
          onClose={() => setShowTicketModal(false)}
          onSave={handleTicketSave}
        />
      )}

      {/* Hero header */}
      <div className="bg-gradient-to-br from-primary to-primary/80 text-on-primary px-3 sm:px-6 md:px-margin pt-4 sm:pt-gutter pb-16 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-4 right-4 w-32 h-32 rounded-full border-4 border-on-primary" />
          <div className="absolute bottom-2 right-16 w-16 h-16 rounded-full border-2 border-on-primary" />
        </div>
        <div className="relative">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => setSelectedId(null)}
              className="flex items-center gap-1 text-on-primary/80 hover:text-on-primary transition-colors"
            >
              <Icon name="arrow_back" size={18} />
              <span className="text-label-sm">Retour</span>
            </button>

            {/* Cloche — Mes distinctions */}
            <div className="relative">
              <button
                onClick={() => setShowAwards(v => !v)}
                className="relative w-10 h-10 rounded-full flex items-center justify-center bg-on-primary/15 hover:bg-on-primary/25 text-on-primary transition-colors"
                title="Mes distinctions"
              >
                <Icon name="notifications" size={20} />
                {awards.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-amber-400 text-[10px] font-black text-amber-950 rounded-full flex items-center justify-center border border-on-primary/40">
                    {awards.length}
                  </span>
                )}
              </button>
              {showAwards && (
                <>
                  <div className="fixed inset-0 z-[150]" onClick={() => setShowAwards(false)} />
                  <div className="absolute right-0 top-12 w-[20rem] max-w-[calc(100vw-2rem)] bg-surface rounded-2xl shadow-xl border border-outline-variant/20 z-[160] overflow-hidden text-on-surface">
                    <div className="px-4 py-3 border-b border-outline-variant/10 flex items-center gap-2">
                      <Icon name="verified" size={18} className="text-primary" />
                      <p className="font-bold text-sm">Mes distinctions</p>
                    </div>
                    {awardMsg && <div className="px-4 py-2 text-xs bg-surface-container-high">{awardMsg}</div>}
                    <div className="max-h-[22rem] overflow-y-auto">
                      {awards.length === 0 ? (
                        <div className="px-4 py-6 text-center">
                          <Icon name="verified" size={28} className="opacity-25 mb-1" />
                          <p className="text-xs text-on-surface-variant">Pas encore de distinction. Chaque loyer réglé à temps vous en rapproche&nbsp;! 💪</p>
                        </div>
                      ) : awards.map(a => {
                        const def = AWARD_BY_KEY[a.award_type]; const color = AWARD_THEME[a.award_type] || '#785a00';
                        return (
                          <div key={a.id} className="px-4 py-3 border-b border-outline-variant/10 last:border-0">
                            <div className="flex items-center gap-2">
                              <span className="w-8 h-8 rounded-full flex items-center justify-center text-lg flex-shrink-0" style={{ background: color + '22' }}>{def?.emoji || '🏅'}</span>
                              <div className="min-w-0">
                                <p className="text-sm font-bold leading-tight" style={{ color }}>{def?.label || a.label}</p>
                                <p className="text-[11px] text-on-surface-variant">Exercice {a.year}</p>
                              </div>
                            </div>
                            <div className="flex gap-1.5 mt-2">
                              <button onClick={() => viewAwardPDF(a)} className="flex-1 inline-flex items-center justify-center gap-1 bg-primary text-on-primary rounded-lg px-2 py-1.5 text-xs font-semibold"><Icon name="visibility" size={14} /> Voir</button>
                              <button onClick={() => shareAward(a)} className="flex-1 inline-flex items-center justify-center gap-1 bg-green-100 text-green-700 rounded-lg px-2 py-1.5 text-xs font-semibold"><Icon name="share" size={14} /> Partager</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-md">
            {tenant.avatar
              ? <img src={tenant.avatar} alt="" className="w-16 h-16 rounded-full object-cover border-2 border-on-primary/40 flex-shrink-0" />
              : <div className={`w-16 h-16 rounded-full flex items-center justify-center font-bold text-xl flex-shrink-0 border-2 border-on-primary/40 ${tenant.color || 'bg-primary-container'}`}>{tenant.initials || tenantName[0]}</div>
            }
            <div className="min-w-0">
              <p className="text-on-primary/70 text-label-sm">Bonjour,</p>
              <h1 className="font-h2 text-h2 font-bold">{tenantName}</h1>
              {multiBien ? (
                <select
                  value={String(contract?.id ?? '')}
                  onChange={(e) => setSelectedContractId(e.target.value)}
                  className="mt-1 max-w-full bg-on-primary/15 text-on-primary text-body-sm font-semibold rounded-lg px-2 py-1 border border-on-primary/30 focus:outline-none"
                >
                  {tenantContracts.map((c) => (
                    <option key={c.id} value={String(c.id)} className="text-on-surface">
                      {c.propertyName || 'Bien'}{c.status && c.status !== 'Actif' ? ` (${c.status})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-on-primary/80 text-body-sm">{contract?.propertyName || tenant.property || '—'}</p>
              )}
            </div>
          </div>
          {multiBien && (
            <p className="text-on-primary/70 text-[11px] mt-2 flex items-center gap-1">
              <Icon name="domain" size={13} /> {tenantContracts.length} biens — choisissez l'appartement à consulter ci-dessus
            </p>
          )}
        </div>
      </div>

      {/* Floating card */}
      <div className="px-4 -mt-8 relative z-10">
        <div className="bg-surface-container-lowest rounded-2xl shadow-modal border border-outline-variant/20 p-md grid grid-cols-3 gap-md">
          <div className="text-center">
            <p className="text-h2 font-h2 font-black text-green-600">{paidPayments.length}</p>
            <p className="text-label-sm text-on-surface-variant">Payés</p>
          </div>
          <div className="text-center border-x border-outline-variant/20">
            <p className={`text-h2 font-h2 font-black ${unpaidPayments.length > 0 ? 'text-error' : 'text-on-surface'}`}>{unpaidPayments.length}</p>
            <p className="text-label-sm text-on-surface-variant">Impayés</p>
          </div>
          <div className="text-center">
            <p className="text-h2 font-h2 font-black text-primary">{tenantTickets.filter(t => t.status !== 'Résolu').length}</p>
            <p className="text-label-sm text-on-surface-variant">Tickets</p>
          </div>
        </div>
      </div>

      {/* Tabs — grille 4 colonnes sur mobile (toutes les icônes restent visibles,
          sur 2 lignes) ; rangée flex sur écran large. Avant, les 7 onglets étaient
          forcés sur une seule ligne et les derniers (Documents, Messages) étaient
          coupés hors de l'écran sur téléphone. */}
      <div className="px-4 mt-4">
        <div className="grid grid-cols-4 sm:flex gap-1 bg-surface-container rounded-xl p-1">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full sm:flex-1 flex flex-col items-center gap-0.5 py-2 px-1 rounded-lg text-label-sm font-bold transition-all ${
                activeTab === tab.id
                  ? 'bg-surface-container-lowest shadow-sm text-primary'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon name={tab.icon} size={18} filled={activeTab === tab.id} />
              <span className="text-[10px]">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="px-4 mt-4 flex flex-col gap-4">

        {/* ── HOME ── */}
        {activeTab === 'home' && (
          <>
            {/* Pay rent CTA */}
            {contract && (
              <div className="bg-gradient-to-r from-primary/10 to-tertiary/10 border border-primary/20 rounded-2xl p-md">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-label-sm text-on-surface-variant">Prochain loyer</p>
                    <p className="font-h2 text-h2 font-black text-on-surface">{fmt(nextRentAmount)}</p>
                    <p className="text-label-sm text-on-surface-variant">Bail jusqu'au {nextDueDate}</p>
                  </div>
                  <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
                    <Icon name="payments" size={28} className="text-primary" />
                  </div>
                </div>
                <button
                  onClick={() => setShowPayModal(true)}
                  className="w-full py-3 bg-primary text-on-primary rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                >
                  <Icon name="smartphone" size={18} />
                  Payer via Mobile Money
                </button>
              </div>
            )}

            {/* Unpaid alert */}
            {unpaidPayments.length > 0 && (
              <button onClick={() => setActiveTab('arrears')} className="w-full text-left bg-error/5 border border-error/20 rounded-2xl p-md flex items-start gap-3 hover:bg-error/10 transition-colors">
                <Icon name="warning" size={20} className="text-error flex-shrink-0 mt-0.5" filled />
                <div className="flex-1">
                  <p className="font-bold text-on-surface">
                    {unpaidPayments.length} paiement(s) en attente
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    Total à régler : <span className="font-bold text-error">{fmt(totalDue)}</span>
                    {totalPenalties > 0 && <> (dont {fmt(totalPenalties)} de pénalités)</>}
                  </p>
                  <p className="text-[11px] text-primary font-semibold mt-1">Voir le détail des arriérés →</p>
                </div>
              </button>
            )}

            {/* Contract card */}
            {contract ? (
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
                <div className="px-md py-3 border-b border-outline-variant/20 flex items-center gap-2">
                  <Icon name="description" className="text-primary" size={18} />
                  <h3 className="font-bold text-on-surface">Mon Bail</h3>
                </div>
                <div className="p-md grid grid-cols-2 gap-3">
                  {[
                    { icon: 'home', label: 'Bien loué', value: contract.propertyName },
                    { icon: 'payments', label: 'Loyer mensuel', value: fmt(contract.rent) },
                    { icon: 'event', label: 'Fin du bail', value: contract.endDate },
                    { icon: 'verified_user', label: 'Caution', value: fmt(contract.deposit || contract.rent * 2) },
                  ].map(r => (
                    <div key={r.label} className="bg-surface-container rounded-xl p-3">
                      <Icon name={r.icon} size={16} className="text-primary mb-1" />
                      <p className="text-label-sm text-on-surface-variant">{r.label}</p>
                      <p className="text-label-md font-bold text-on-surface text-sm">{r.value || '—'}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-md text-center text-on-surface-variant">
                <Icon name="description" size={32} className="opacity-30 mb-2" />
                <p>Aucun contrat actif trouvé</p>
              </div>
            )}

            {/* Open tickets summary */}
            {tenantTickets.filter(t => t.status !== 'Résolu').length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-md">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="engineering" size={18} className="text-amber-600" />
                  <p className="font-bold text-amber-800">
                    {tenantTickets.filter(t => t.status !== 'Résolu').length} ticket(s) en cours
                  </p>
                </div>
                {tenantTickets.filter(t => t.status !== 'Résolu').slice(0, 2).map(t => (
                  <div key={t.id} className="text-body-sm text-amber-700 flex items-center gap-1 mt-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 flex-shrink-0" />
                    {t.title}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── PAYMENTS ── */}
        {activeTab === 'payments' && (
          <>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-on-surface">Historique des paiements</h3>
              <button
                onClick={() => setShowPayModal(true)}
                className="flex items-center gap-1.5 bg-primary text-on-primary text-label-sm font-bold px-3 py-1.5 rounded-lg"
              >
                <Icon name="add" size={16} />
                Payer
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                <p className="text-green-700 font-black text-h2">{fmt(totalPaid)}</p>
                <p className="text-label-sm text-green-600">Total versé</p>
              </div>
              <div className="bg-error/5 border border-error/20 rounded-xl p-3 text-center">
                <p className={`font-black text-h2 ${unpaidPayments.length > 0 ? 'text-error' : 'text-green-600'}`}>
                  {fmt(totalArrears)}
                </p>
                <p className="text-label-sm text-on-surface-variant">Impayés</p>
                {totalPenalties > 0 && (
                  <p className="text-[11px] font-bold text-error mt-0.5">+ {fmt(totalPenalties)} pénalités</p>
                )}
              </div>
            </div>
            {totalPenalties > 0 && (
              <button
                onClick={() => setActiveTab('arrears')}
                className="w-full bg-error/5 border border-error/20 rounded-xl p-3 flex items-center justify-between text-left hover:bg-error/10 transition-colors"
              >
                <span className="flex items-center gap-2 text-error">
                  <Icon name="warning" size={18} filled />
                  <span className="text-body-sm font-bold">{penaltyCount} mois en pénalité — total à régler {fmt(totalDue)}</span>
                </span>
                <Icon name="arrow_forward" size={18} className="text-error" />
              </button>
            )}
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
              {tenantPayments.length === 0 ? (
                <div className="text-center py-10 text-on-surface-variant">
                  <Icon name="payments" size={32} className="opacity-30 mb-2" />
                  <p>Aucun paiement enregistré</p>
                </div>
              ) : (
                tenantPayments.map(p => (
                  <QuittanceRow
                    key={p.id}
                    payment={p}
                    onDownload={handleDownloadQuittance}
                  />
                ))
              )}
            </div>
          </>
        )}

        {/* ── ARRIÉRÉS & PÉNALITÉS ── */}
        {activeTab === 'arrears' && (
          <>
            <h3 className="font-bold text-on-surface">Arriérés & pénalités</h3>
            <p className="text-body-sm text-on-surface-variant -mt-2">
              Le loyer doit être réglé avant le {PENALTY_DAY} du mois. Passé cette date, une pénalité de {PENALTY_PCT}% s'applique et se cumule chaque mois.
            </p>

            {/* Tableau de bord : total dû */}
            <div className="bg-gradient-to-br from-error/10 to-amber-500/10 border border-error/20 rounded-2xl p-md">
              <p className="text-label-sm text-on-surface-variant">Total à régler (arriérés + pénalités)</p>
              <p className="font-h1 text-h1 font-black text-error">{fmt(totalDue)}</p>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div className="bg-surface-container-lowest rounded-xl p-3">
                  <p className="text-label-sm text-on-surface-variant">Loyers impayés</p>
                  <p className="font-bold text-on-surface">{fmt(totalArrears)}</p>
                </div>
                <div className="bg-surface-container-lowest rounded-xl p-3">
                  <p className="text-label-sm text-on-surface-variant">Pénalités cumulées</p>
                  <p className="font-bold text-error">{fmt(totalPenalties)}</p>
                  <p className="text-[11px] text-on-surface-variant">{penaltyCount} mois en pénalité</p>
                </div>
              </div>
            </div>

            {/* Détail par mois */}
            {arrears.length === 0 ? (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-8 text-center">
                <Icon name="check_circle" size={40} className="text-green-600 opacity-80 mb-2" filled />
                <p className="font-bold text-green-800">Aucun arriéré 🎉</p>
                <p className="text-body-sm text-green-700">Vous êtes à jour dans vos paiements. Bravo !</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {arrears.map(p => (
                  <div key={p.id} className="bg-surface-container-lowest rounded-xl border border-outline-variant/20 p-md">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-on-surface">{p.month || 'Mois —'}</p>
                        <p className="text-label-sm text-on-surface-variant">Loyer : {fmt(p.amount || 0)}</p>
                      </div>
                      {p._penalty > 0 ? (
                        <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-error/10 text-error whitespace-nowrap">
                          Pénalité +{fmt(p._penalty)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap">
                          En attente
                        </span>
                      )}
                    </div>
                    {p._penalty > 0 && (
                      <div className="mt-2 pt-2 border-t border-outline-variant/15 flex items-center justify-between">
                        <span className="text-body-sm text-on-surface-variant">À régler pour ce mois</span>
                        <span className="font-bold text-error">{fmt((p.amount || 0) + p._penalty)}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ── TICKETS ── */}
        {activeTab === 'tickets' && (
          <>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-on-surface">Mes tickets maintenance</h3>
              <button
                onClick={() => setShowTicketModal(true)}
                className="flex items-center gap-1.5 bg-primary text-on-primary text-label-sm font-bold px-3 py-1.5 rounded-lg"
              >
                <Icon name="add" size={16} />
                Nouveau
              </button>
            </div>
            {tenantTickets.length === 0 ? (
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-8 text-center text-on-surface-variant">
                <Icon name="engineering" size={40} className="opacity-30 mb-2" />
                <p className="font-bold mb-1">Aucun ticket ouvert</p>
                <p className="text-body-sm">Signalez un problème avec le bouton ci-dessus</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {tenantTickets.map(t => {
                  const tech = t.technician || {};
                  const hasTech = !!(tech.name);
                  const done = t.status === 'Résolu';
                  const draft = ticketDraft[t.id] || {};
                  return (
                  <div key={t.id} className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-md">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge label={t.priority} />
                        <Badge label={t.status} />
                        {t.charge === 'locataire' && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">À votre charge</span>}
                        {t.charge === 'agence' && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800">Charge agence</span>}
                      </div>
                      <span className="text-label-sm text-on-surface-variant font-mono">{t.id}</span>
                    </div>
                    <p className="font-bold text-on-surface">{t.title}</p>
                    {t.description && <p className="text-body-sm text-on-surface-variant mt-1">{t.description}</p>}
                    <p className="text-label-sm text-on-surface-variant mt-2">
                      <Icon name="calendar_today" size={12} className="inline mr-1" />
                      Signalé le {t.reportedAt}
                    </p>

                    {/* ── Suivi de l'intervention ─────────────────────────── */}
                    {!t.charge && !done && (
                      <div className="mt-3 text-body-sm text-on-surface-variant bg-surface-container rounded-xl p-3 flex items-center gap-2">
                        <Icon name="hourglass_empty" size={16} className="text-primary" />
                        En attente de traitement par la gestion.
                      </div>
                    )}

                    {/* CHARGE = AGENCE : le locataire propose ses disponibilités */}
                    {t.charge === 'agence' && !done && (
                      <div className="mt-3 bg-green-50 border border-green-200 rounded-xl p-3 flex flex-col gap-2">
                        <p className="text-body-sm text-green-900">
                          <Icon name="engineering" size={15} className="inline mr-1" />
                          L'agence enverra un technicien. Indiquez vos jours et heures de disponibilité.
                        </p>
                        {hasTech ? (
                          <p className="text-body-sm text-green-900 font-semibold">
                            Technicien assigné : {tech.name}{tech.phone ? ` · ${tech.phone}` : ''}
                          </p>
                        ) : (
                          <>
                            <textarea
                              value={draft.availability ?? t.tenantAvailability ?? ''}
                              onChange={e => setDraft(t.id, 'availability', e.target.value)}
                              rows={2}
                              placeholder="Ex : lundi–vendredi 9h-12h, samedi matin…"
                              className="w-full border border-green-300 bg-white rounded-lg px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-green-400"
                            />
                            <button
                              onClick={() => updateMyTicket(t, { tenantAvailability: (draft.availability ?? t.tenantAvailability ?? '').trim() })}
                              disabled={!(draft.availability ?? t.tenantAvailability ?? '').trim()}
                              className="self-start bg-green-600 text-white rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-40"
                            >
                              {t.tenantAvailability ? 'Mettre à jour mes disponibilités' : 'Envoyer mes disponibilités'}
                            </button>
                          </>
                        )}
                        {t.tenantAvailability && !hasTech && (
                          <p className="text-[11px] text-green-800">Disponibilités transmises : {t.tenantAvailability}</p>
                        )}
                      </div>
                    )}

                    {/* CHARGE = LOCATAIRE : coordonnées du technicien + avis après travaux */}
                    {t.charge === 'locataire' && !done && (
                      <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-col gap-2">
                        <p className="text-body-sm text-amber-900">
                          <Icon name="info" size={15} className="inline mr-1" />
                          Cette intervention est à votre charge.
                        </p>
                        {hasTech ? (
                          <div className="text-body-sm text-amber-900">
                            <p className="font-semibold">Technicien proposé :</p>
                            <p>{tech.name}{tech.phone ? <> · <a href={`tel:${tech.phone}`} className="underline">{tech.phone}</a></> : null}</p>
                          </div>
                        ) : (
                          <p className="text-body-sm text-amber-800 italic">La gestion va vous communiquer les coordonnées d'un technicien.</p>
                        )}
                        {hasTech && (
                          <div className="flex flex-col gap-1 mt-1">
                            <label className="text-[11px] font-bold text-amber-800 uppercase">Votre avis sur le travail</label>
                            <textarea
                              value={draft.review ?? t.tenantReview ?? ''}
                              onChange={e => setDraft(t.id, 'review', e.target.value)}
                              rows={2}
                              placeholder="Le problème est-il résolu ? Qualité de l'intervention…"
                              className="w-full border border-amber-300 bg-white rounded-lg px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-amber-400"
                            />
                            <button
                              onClick={() => updateMyTicket(t, { tenantReview: (draft.review ?? t.tenantReview ?? '').trim() })}
                              disabled={!(draft.review ?? t.tenantReview ?? '').trim()}
                              className="self-start bg-amber-600 text-white rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-40"
                            >
                              {t.tenantReview ? 'Mettre à jour mon avis' : 'Envoyer mon avis'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {done && (
                      <div className="mt-3 bg-surface-container rounded-xl p-3 text-body-sm text-on-surface-variant">
                        <p className="flex items-center gap-2 text-green-700 font-semibold"><Icon name="check_circle" size={16} filled /> Ticket clôturé</p>
                        {t.closingNote && <p className="mt-1">Note de clôture : {t.closingNote}</p>}
                        {t.tenantReview && <p className="mt-1 italic">Votre avis : {t.tenantReview}</p>}
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ── DOCS ── */}
        {activeTab === 'messages' && (
          <>
            <h3 className="font-bold text-on-surface">Messages</h3>
            <p className="text-body-sm text-on-surface-variant -mt-2">Échangez directement avec la gestion</p>
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 min-h-[220px] max-h-[400px] overflow-y-auto p-4 flex flex-col gap-3">
              {(tenantConversation?.messages || []).length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 text-on-surface-variant">
                  <Icon name="chat_bubble_outline" size={40} className="opacity-30 mb-2" />
                  <p className="text-sm">Aucun message. Commencez la discussion.</p>
                </div>
              ) : (
                tenantConversation.messages.map((m, i) => (
                  <div key={i} className={`flex ${m.from === 'me' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-3 py-2 ${m.from === 'me' ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface'}`}>
                      <p className="text-sm">{m.text}</p>
                      <p className="text-[10px] opacity-60 mt-0.5 text-right">{m.time}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="flex gap-2">
              <input
                value={msgText}
                onChange={e => setMsgText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); } }}
                placeholder="Votre message..."
                className="flex-1 border border-outline-variant/40 bg-surface-container rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 text-on-surface"
              />
              <button
                onClick={handleSendMessage}
                disabled={!msgText.trim()}
                className="bg-primary text-on-primary rounded-xl px-4 py-2.5 disabled:opacity-40 hover:bg-primary/90 transition-colors"
              >
                <Icon name="send" size={18} />
              </button>
            </div>
          </>
        )}

        {activeTab === 'edl' && (
          <>
            <h3 className="font-bold text-on-surface">États des lieux</h3>
            <p className="text-body-sm text-on-surface-variant -mt-2">
              Consultez vos états des lieux et signez électroniquement
            </p>
            {(() => {
              const STATUS_LABELS = { DRAFT: 'Brouillon', IN_PROGRESS: 'En cours', PENDING_SIGNATURE: 'À signer', COMPLETED: 'Complété' };
              const STATUS_CLS = { DRAFT: 'bg-slate-100 text-slate-700', IN_PROGRESS: 'bg-blue-100 text-blue-800', PENDING_SIGNATURE: 'bg-amber-100 text-amber-800', COMPLETED: 'bg-green-100 text-green-800' };
              const tenantInspections = (inspections || []).filter(i =>
                i.tenantId === tenant?.id ||
                (tenant?.name && i.tenantName && i.tenantName.toLowerCase() === tenant.name.toLowerCase())
              );
              if (tenantInspections.length === 0) return (
                <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-8 text-center text-on-surface-variant">
                  <Icon name="home_work" size={40} className="opacity-30 mb-2" />
                  <p>Aucun état des lieux disponible</p>
                </div>
              );
              return (
                <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
                  {tenantInspections.map(insp => (
                    <div key={insp.id} className="flex items-center justify-between px-md py-3 border-b border-outline-variant/10 last:border-0">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${insp.type === 'ENTRY' ? 'bg-tertiary/10' : 'bg-error/10'}`}>
                          <Icon name={insp.type === 'ENTRY' ? 'login' : 'logout'} size={20} className={insp.type === 'ENTRY' ? 'text-tertiary' : 'text-error'} />
                        </div>
                        <div>
                          <p className="font-bold text-on-surface text-label-md">{insp.ref} — {insp.type === 'ENTRY' ? 'Entrée' : 'Sortie'}</p>
                          <p className="text-body-sm text-on-surface-variant">
                            {insp.propertyName} {insp.unitRef ? `• ${insp.unitRef}` : ''} — {insp.scheduledDate ? new Date(insp.scheduledDate).toLocaleDateString('fr-FR') : '—'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-label-sm font-bold px-2.5 py-0.5 rounded-full ${STATUS_CLS[insp.status] || 'bg-gray-100 text-gray-700'}`}>
                          {STATUS_LABELS[insp.status] || insp.status}
                        </span>
                        {insp.status === 'PENDING_SIGNATURE' && !insp.tenantSignature && (
                          <span className="flex items-center gap-1 text-amber-700 text-label-sm font-bold">
                            <Icon name="draw" size={14} />
                            Action requise
                          </span>
                        )}
                        {insp.tenantSignature && (
                          <Icon name="verified" size={18} className="text-green-600" title="Signé" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </>
        )}

        {activeTab === 'docs' && (
          <>
            <h3 className="font-bold text-on-surface">Documents et quittances</h3>
            <p className="text-body-sm text-on-surface-variant -mt-2">
              Téléchargez vos quittances de loyer payées
            </p>
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
              {paidPayments.length === 0 ? (
                <div className="text-center py-10 text-on-surface-variant">
                  <Icon name="folder_open" size={40} className="opacity-30 mb-2" />
                  <p>Aucune quittance disponible</p>
                </div>
              ) : (
                paidPayments.map(p => (
                  <div key={p.id} className="flex items-center justify-between px-md py-3 border-b border-outline-variant/10 last:border-0">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                        <Icon name="receipt_long" size={20} className="text-primary" />
                      </div>
                      <div>
                        <p className="font-bold text-on-surface text-label-md">Quittance {p.month}</p>
                        <p className="text-body-sm text-on-surface-variant">{fmt(p.amount)} — Payé le {p.paidDate}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDownloadQuittance(p)}
                        className="flex items-center gap-1.5 bg-primary/10 hover:bg-primary/20 text-primary text-label-sm font-bold px-3 py-1.5 rounded-lg transition-colors"
                        title="Télécharger PDF"
                      >
                        <Icon name="download" size={16} />
                        PDF
                      </button>
                      <button
                        onClick={() => {
                          const phone = phoneForWA(tenant?.phone);
                          if (!phone) { alert('Numéro de téléphone manquant pour ce locataire.'); return; }
                          const msg = encodeURIComponent(`Bonjour ${tenantName},\n\nVotre quittance de loyer pour ${p.month} d'un montant de ${fmt(p.amount)} est disponible.\nPropriété : ${contract?.propertyName || tenant?.property || '—'}\nDate de paiement : ${p.paidDate || '—'}\n\nMerci pour votre règlement.\n\n— ${orgSettings?.companyName || 'Minsouah Immobilier'}`);
                          window.open(`https://wa.me/${phone}?text=${msg}`, '_blank');
                        }}
                        className="flex items-center gap-1.5 bg-green-100 hover:bg-green-200 text-green-700 text-label-sm font-bold px-3 py-1.5 rounded-lg transition-colors"
                        title="Envoyer via WhatsApp"
                      >
                        <Icon name="chat" size={16} />
                        WhatsApp
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* ── Rapports d'état des lieux ── */}
            {(() => {
              const tenantInspections = (inspections || []).filter(i =>
                i.tenantId === tenant?.id ||
                (tenant?.name && i.tenantName && i.tenantName.toLowerCase() === tenant.name.toLowerCase())
              );
              if (tenantInspections.length === 0) return null;
              const TYPE_LABEL = { ENTRY: "Entrée", EXIT: "Sortie" };
              const TYPE_COLOR = { ENTRY: 'bg-green-100 text-green-700', EXIT: 'bg-red-100 text-red-700' };
              const TYPE_ICON  = { ENTRY: 'login', EXIT: 'logout' };
              return (
                <>
                  <h3 className="font-bold text-on-surface mt-4">Rapports d'état des lieux</h3>
                  <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 overflow-hidden">
                    {tenantInspections.map(insp => (
                      <div key={insp.id} className="flex items-center justify-between px-md py-3 border-b border-outline-variant/10 last:border-0">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${TYPE_COLOR[insp.type] || 'bg-surface-container'}`}>
                            <Icon name={TYPE_ICON[insp.type] || 'home_work'} size={20} />
                          </div>
                          <div>
                            <p className="font-bold text-on-surface text-label-md">
                              État des lieux {TYPE_LABEL[insp.type] || insp.type} — {insp.ref}
                            </p>
                            <p className="text-body-sm text-on-surface-variant">
                              {insp.propertyName || '—'}{insp.unitRef ? ` · ${insp.unitRef}` : ''} · {insp.scheduledDate ? new Date(insp.scheduledDate).toLocaleDateString('fr-FR') : '—'}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => openEDLReport(insp)}
                          className="flex items-center gap-1.5 bg-primary/10 hover:bg-primary/20 text-primary text-label-sm font-bold px-3 py-1.5 rounded-lg transition-colors"
                          title="Imprimer / Télécharger"
                        >
                          <Icon name="download" size={16} />
                          Rapport
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}

            {/* ── Documents du dossier ── */}
            <h3 className="font-bold text-on-surface mt-4">Documents du dossier</h3>
            <p className="text-body-sm text-on-surface-variant -mt-2">
              Pièce d'identité, contrat, justificatifs — joignez et consultez les documents du locataire.
            </p>
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-4">
              {tenant?.id
                ? <TenantDocuments tenantId={tenant.id} tenantName={tenantName} />
                : <p className="text-body-sm text-on-surface-variant">Sélectionnez un locataire.</p>}
            </div>
          </>
        )}

        {/* ── DISTINCTIONS (Minsouah Reconnaissance), classées par année ── */}
        {activeTab === 'awards' && (
          <>
            <div className="text-center">
              <h3 className="font-bold text-on-surface flex items-center justify-center gap-2"><Icon name="verified" size={20} className="text-primary" /> Mes distinctions</h3>
              <p className="text-body-sm text-on-surface-variant italic">« Votre sérieux mérite d'être reconnu. »</p>
            </div>
            {awardMsg && <div className="bg-surface-container-high rounded-xl px-4 py-2 text-sm text-center">{awardMsg}</div>}

            {awards.length === 0 ? (
              <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3"><Icon name="emoji_events" size={32} className="text-primary" /></div>
                <h4 className="font-bold text-on-surface">Votre reconnaissance se construit !</h4>
                <p className="text-on-surface-variant text-sm mt-2">Vous n'avez pas encore de distinction. Chaque loyer réglé à temps vous en rapproche — continuez ainsi ! 💪</p>
              </div>
            ) : awardsByYear.map(([yr, list]) => (
              <div key={yr} className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-on-surface-variant uppercase tracking-wider">Exercice {yr}</span>
                  <span className="flex-1 h-px bg-outline-variant/30" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {list.map(a => {
                    const def = AWARD_BY_KEY[a.award_type]; const color = AWARD_THEME[a.award_type] || '#785a00';
                    return (
                      <div key={a.id} className="bg-surface-container-lowest rounded-2xl border overflow-hidden" style={{ borderColor: color + '33' }}>
                        <div className="p-4 text-center" style={{ background: color + '12' }}>
                          <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-1 text-xl" style={{ background: color + '22' }}>{def?.emoji || '🏅'}</div>
                          <p className="font-black" style={{ color }}>{def?.label || a.label}</p>
                          <p className="text-[11px] text-on-surface-variant">Certificat N° {a.certificate_number}</p>
                        </div>
                        <div className="p-3 flex gap-2">
                          <button onClick={() => viewAwardPDF(a)} className="flex-1 inline-flex items-center justify-center gap-1 bg-primary text-on-primary rounded-lg px-2 py-2 text-xs font-semibold"><Icon name="visibility" size={15} /> Voir / PDF</button>
                          <button onClick={() => shareAward(a)} className="flex-1 inline-flex items-center justify-center gap-1 bg-green-100 text-green-700 rounded-lg px-2 py-2 text-xs font-semibold"><Icon name="share" size={15} /> Partager</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
