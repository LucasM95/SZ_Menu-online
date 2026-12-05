import { useState } from 'react';
import { CheckCircle, MessageCircle, QrCode, RotateCcw } from 'lucide-react';
import { CartaoAcompanhamento, pedidoFinalizado } from './PedidosEmCurso';
import PagamentoPix from './PagamentoPix';

export default function Sucesso({
  pedidoId,
  linkWhatsapp,
  acompanhamento,
  naMesa = false,
  semTelefone = false,
  pix = null,
  onPixPago,
  onRefazerPedido,
  onNovoPedido,
}) {
  // Pix pelo site: o pedido só está feito depois do pagamento
  const [pixStatus, setPixStatus] = useState(pix?.status || null);
  const aguardandoPix = pix && pixStatus === 'PENDENTE';
  const pixExpirado = pix && pixStatus === 'EXPIRADO';

  const mudouPix = (status) => {
    setPixStatus(status);
    if (status === 'PAGO') onPixPago?.();
  };

  // ---------- 1. Falta pagar o Pix
  if (aguardandoPix) {
    return (
      <section className="card card--estreito sucesso">
        <QrCode size={48} className="sucesso__icone sucesso__icone--pix" aria-hidden="true" />
        <h2 className="titulo-secao">Falta só o pagamento</h2>
        <p className="texto-suave">
          Pague o Pix para confirmar o pedido. Assim que o pagamento entrar, ele vai para a loja.
        </p>
        <PagamentoPix pedidoId={pedidoId} pix={pix} onMudou={mudouPix} />
      </section>
    );
  }

  // ---------- 2. O prazo do Pix acabou: o pedido foi cancelado
  if (pixExpirado) {
    return (
      <section className="card card--estreito sucesso">
        <PagamentoPix pedidoId={pedidoId} pix={{ ...pix, status: 'EXPIRADO' }} onMudou={mudouPix} />
        {onRefazerPedido && (
          <button type="button" className="btn-primario" onClick={onRefazerPedido}>
            <RotateCcw size={18} aria-hidden="true" /> Refazer o pedido
          </button>
        )}
        <button type="button" className="btn-secundario" onClick={onNovoPedido}>
          Voltar ao cardápio
        </button>
      </section>
    );
  }

  // ---------- 3. Pedido feito (sem Pix pelo site, ou Pix já pago)
  // Mesa: quando a mesa é fechada no caixa (ou no app de fechamento), o cartão some
  const mesaFechada = naMesa && acompanhamento && pedidoFinalizado(acompanhamento);
  return (
    <section className="card card--estreito sucesso">
      <CheckCircle size={56} className="sucesso__icone" aria-hidden="true" />
      <h2 className="titulo-secao">{pix ? 'Pedido confirmado!' : 'Pedido registrado!'}</h2>
      <p className="sucesso__numero">Pedido nº {pedidoId}</p>

      {pix && <PagamentoPix pedidoId={pedidoId} pix={{ ...pix, status: 'PAGO' }} onMudou={mudouPix} />}

      {/* Acompanhamento ao vivo: atualiza sozinho enquanto a tela estiver aberta */}
      {naMesa && semTelefone ? (
        // Sem WhatsApp não há como acompanhar: o pedido já foi enviado para o caixa
        <p className="texto-suave">Seu pedido foi enviado para o caixa e chega na sua mesa em breve.</p>
      ) : mesaFechada ? (
        <p className="texto-suave">Mesa fechada. Obrigado pela visita!</p>
      ) : (
        <div className="sucesso__acomp">
          {acompanhamento ? (
            <CartaoAcompanhamento pedido={acompanhamento} comContato={false} />
          ) : (
            <p className="texto-suave">Buscando o andamento do seu pedido…</p>
          )}
          <p className="sucesso__dica">Esta tela atualiza sozinha. Pode deixar aberta para acompanhar.</p>
        </div>
      )}

      {linkWhatsapp ? (
        <>
          <p className="texto-suave">
            Caso queira entrar em contato, envie o resumo do pedido para a nossa loja pelo WhatsApp. A mensagem já vai pronta.
          </p>
          <a className="btn-whatsapp" href={linkWhatsapp} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={20} aria-hidden="true" />
            Enviar pedido no WhatsApp
          </a>
        </>
      ) : (
        <p className="texto-suave">Já recebemos seu pedido e vamos começar o preparo.</p>
      )}

      <button type="button" className="btn-secundario" onClick={onNovoPedido}>
        Fazer outro pedido
      </button>
    </section>
  );
}
