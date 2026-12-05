import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, QrCode } from 'lucide-react';
import { removerPixConfig, salvarPixConfig, verPixConfig } from './adminApi';

// Pix automático: o cliente paga pelo site e o pedido só vai para o PDV depois de pago.
// O AppID é colado aqui (fica criptografado) e o webhook é cadastrado na Woovi.
export default function PixWoovi({ token, onSessaoExpirada }) {
  const [info, setInfo] = useState(null);
  const [appId, setAppId] = useState('');
  const [status, setStatus] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const carregar = useCallback(() => {
    verPixConfig(token)
      .then(setInfo)
      .catch((err) => {
        if (err.status === 401) onSessaoExpirada();
        else if (err.status !== 403) setStatus({ tipo: 'erro', texto: err.message }); // 403: não é administrador
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => carregar(), [carregar]);

  const tratar = (err) => (err.status === 401 ? onSessaoExpirada() : setStatus({ tipo: 'erro', texto: err.message }));

  const salvar = async (e) => {
    e.preventDefault();
    if (!appId.trim()) {
      setStatus({ tipo: 'erro', texto: 'Cole o AppID gerado na Woovi.' });
      return;
    }
    setOcupado(true);
    setStatus({ tipo: '', texto: 'Conferindo o AppID na Woovi…' });
    try {
      await salvarPixConfig(token, appId.trim(), true);
      setAppId('');
      setStatus({ tipo: 'ok', texto: 'AppID conferido e salvo. O Pix automático está ligado.' });
      carregar();
    } catch (err) {
      tratar(err);
    } finally {
      setOcupado(false);
    }
  };

  const ligarDesligar = async (ativo) => {
    setOcupado(true);
    try {
      await salvarPixConfig(token, '', ativo);
      setStatus({ tipo: 'ok', texto: ativo ? 'Pix automático ligado.' : 'Pix automático desligado: o Pix volta a ser conferido no caixa.' });
      carregar();
    } catch (err) {
      tratar(err);
    } finally {
      setOcupado(false);
    }
  };

  const remover = async () => {
    if (!window.confirm('Remover o AppID da Woovi desta loja? O Pix volta a ser conferido no caixa.')) return;
    setOcupado(true);
    try {
      await removerPixConfig(token);
      setStatus({ tipo: 'ok', texto: 'AppID removido.' });
      carregar();
    } catch (err) {
      tratar(err);
    } finally {
      setOcupado(false);
    }
  };

  const copiarWebhook = async () => {
    try {
      await navigator.clipboard.writeText(info.webhook);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sem permissão: o endereço está visível para copiar à mão */
    }
  };

  if (!info) return status.texto ? <p className="adm-erro">{status.texto}</p> : null;

  const ligado = info.configurado && info.ativo;
  return (
    <section className="adm-integ adm-pix">
      <div className="adm-integ__topo">
        <QrCode size={20} aria-hidden="true" />
        <strong>Pix automático (Woovi)</strong>
      </div>

      <p className={`adm-integ__status adm-integ__status--${ligado ? 'verde' : info.configurado ? 'amarelo' : 'cinza'}`}>
        <span className="adm-integ__bolinha" aria-hidden="true" />
        {ligado
          ? `Ligado. O cliente paga pelo site e o pedido só vai para o PDV depois de pago (prazo de ${info.minutosParaPagar} min).`
          : info.configurado
            ? 'Desligado: o Pix é conferido no caixa, como antes.'
            : 'Não configurado: o Pix é conferido no caixa, como antes.'}
      </p>
      {info.atualizadoEm && (
        <p className="adm-dica">
          Configurado por {info.atualizadoPor} em {info.atualizadoEm}.
        </p>
      )}

      <form className="adm-pix__form" onSubmit={salvar}>
        <label htmlFor="adm-pix-appid">{info.configurado ? 'Trocar o AppID' : 'AppID da Woovi desta loja'}</label>
        <input
          id="adm-pix-appid"
          type="password"
          autoComplete="off"
          placeholder="Cole aqui o AppID (Woovi › Aplicações › Autorização)"
          value={appId}
          onChange={(e) => setAppId(e.target.value)}
        />
        <button type="submit" className="adm-btn adm-btn--primario" disabled={ocupado}>
          {ocupado ? 'Conferindo…' : 'Conferir e salvar'}
        </button>
      </form>

      {info.configurado && (
        <div className="adm-pix__acoes">
          {info.ativo ? (
            <button type="button" className="adm-btn" disabled={ocupado} onClick={() => ligarDesligar(false)}>
              Desligar
            </button>
          ) : (
            <button type="button" className="adm-btn adm-btn--rota" disabled={ocupado} onClick={() => ligarDesligar(true)}>
              Ligar
            </button>
          )}
          <button type="button" className="adm-link adm-link--perigo" disabled={ocupado} onClick={remover}>
            Remover AppID
          </button>
        </div>
      )}

      <div className="adm-pix__webhook">
        <p className="adm-dica">
          Na Woovi, cadastre o webhook do evento <strong>“Cobrança paga” (OPENPIX:CHARGE_COMPLETED)</strong> com este
          endereço. Ele confirma o pagamento na hora; sem ele, a confirmação ainda acontece, só que alguns segundos depois.
        </p>
        <div className="adm-pix__url">
          <code>{info.webhook}</code>
          <button type="button" className="adm-btn adm-btn--icone" onClick={copiarWebhook} aria-label="Copiar endereço do webhook">
            {copiado ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {status.texto && (
        <p className={status.tipo === 'erro' ? 'adm-erro' : status.tipo === 'ok' ? 'adm-ok' : 'adm-suave'} role="status">
          {status.texto}
        </p>
      )}
    </section>
  );
}
