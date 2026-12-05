import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle, Clock, Copy, QrCode, XCircle } from 'lucide-react';
import { consultarPix } from '../api';
import { formatarMoeda } from '../utils';

const CONSULTAR_A_CADA = 5000;

function tempo(segundos) {
  const m = Math.floor(segundos / 60);
  return `${m}:${String(segundos % 60).padStart(2, '0')}`;
}

// QR Code e "copia e cola" do Pix (Woovi). Consulta sozinho até o pagamento ser confirmado.
export default function PagamentoPix({ pedidoId, pix, onPago }) {
  const [dados, setDados] = useState(pix);
  const [restante, setRestante] = useState(pix.segundosRestantes ?? null);
  const [copiado, setCopiado] = useState(false);
  const [qr, setQr] = useState('');
  const avisado = useRef(false);
  const status = dados.status;

  // QR Code desenhado aqui a partir do código Pix (não depende da imagem da Woovi carregar)
  useEffect(() => {
    if (!dados.brCode) return;
    QRCode.toDataURL(dados.brCode, { width: 440, margin: 1, errorCorrectionLevel: 'M' })
      .then(setQr)
      .catch(() => setQr(''));
  }, [dados.brCode]);

  // Consulta o pagamento enquanto estiver pendente
  useEffect(() => {
    if (status !== 'PENDENTE') return undefined;
    let ativo = true;
    const consultar = async () => {
      try {
        const r = await consultarPix(pedidoId, pix.token);
        if (!ativo) return;
        setDados((d) => ({ ...d, ...r, brCode: r.brCode ?? d.brCode, qrCodeImage: r.qrCodeImage ?? d.qrCodeImage }));
        if (r.segundosRestantes != null) setRestante(r.segundosRestantes);
      } catch {
        /* sem internet por um instante: tenta de novo */
      }
    };
    const t = setInterval(consultar, CONSULTAR_A_CADA);
    return () => {
      ativo = false;
      clearInterval(t);
    };
  }, [status, pedidoId, pix.token]);

  // Relógio do prazo
  useEffect(() => {
    if (status !== 'PENDENTE' || restante == null) return undefined;
    const t = setInterval(() => setRestante((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [status, restante == null]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (status === 'PAGO' && !avisado.current) {
      avisado.current = true;
      onPago?.();
    }
  }, [status, onPago]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(dados.brCode);
    } catch {
      // navegador sem permissão: seleciona o texto para o cliente copiar
      const campo = document.getElementById('pix-copia-cola');
      campo?.select();
      document.execCommand?.('copy');
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };

  if (status === 'PAGO') {
    return (
      <div className="pix pix--pago" role="status">
        <CheckCircle size={28} aria-hidden="true" />
        <div>
          <strong>Pagamento confirmado!</strong>
          <p>Recebemos seu Pix de {formatarMoeda(dados.valor)}. Seu pedido já foi para a loja.</p>
        </div>
      </div>
    );
  }

  if (status === 'EXPIRADO') {
    return (
      <div className="pix pix--expirado" role="alert">
        <XCircle size={28} aria-hidden="true" />
        <div>
          <strong>O prazo do Pix acabou</strong>
          <p>Não recebemos o pagamento e o pedido foi cancelado. Se quiser, faça o pedido de novo.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pix">
      <div className="pix__topo">
        <QrCode size={22} aria-hidden="true" />
        <strong>Pague {formatarMoeda(dados.valor)} com Pix</strong>
      </div>
      <p className="pix__aviso">Seu pedido vai para a loja assim que o pagamento for confirmado.</p>

      {(qr || dados.qrCodeImage) && <img className="pix__qr" src={qr || dados.qrCodeImage} alt="QR Code do Pix" />}

      <label className="pix__rotulo" htmlFor="pix-copia-cola">
        Pix copia e cola
      </label>
      <textarea id="pix-copia-cola" className="pix__codigo" readOnly rows={3} value={dados.brCode || ''} onFocus={(e) => e.target.select()} />
      <button type="button" className="btn-primario pix__copiar" onClick={copiar}>
        <Copy size={18} aria-hidden="true" /> {copiado ? 'Código copiado!' : 'Copiar código Pix'}
      </button>
      <p className="pix__passos">
        Abra o app do seu banco, escolha <strong>Pix copia e cola</strong> (ou leia o QR Code) e cole o código.
      </p>

      {restante != null && (
        <p className={`pix__prazo ${restante < 120 ? 'pix__prazo--fim' : ''}`}>
          <Clock size={16} aria-hidden="true" /> Pague em até {tempo(restante)}
        </p>
      )}
      <p className="pix__esperando">
        <span className="pix__bolinha" aria-hidden="true" /> Aguardando o pagamento… esta tela confirma sozinha.
      </p>
    </div>
  );
}
