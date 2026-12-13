import { API_URL } from './api';

// ---------- Dinheiro ----------

export const formatarMoeda = (valor) => {
  const n = Number(valor);
  return (Number.isFinite(n) ? n : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

// Evita resíduos de ponto flutuante (ex.: 45.300000000000004)
export const arredondar = (valor) => Math.round((Number(valor) + Number.EPSILON) * 100) / 100;

// Aceita "100", "100,50", "1.000,00", "1.000" e "100.50"
export function parseMoeda(texto) {
  let s = String(texto ?? '').replace(/[^\d.,]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

// ---------- Fotos ----------

// "x-tudo.webp"         -> foto fixa em public/produtos/
// "upload/f1-p12-ab.webp" -> foto enviada pelo painel (fica no banco, servida pela API)
// "https://..."           -> URL completa
export function fotoUrl(foto) {
  if (!foto) return null;
  if (/^https?:\/\//.test(foto)) return foto;
  if (foto.startsWith('upload/')) return `${API_URL}/fotos/${foto.slice(7)}`;
  return `/produtos/${foto}`;
}

// Máscara de moeda estilo caixa eletrônico: os dígitos entram pela direita.
// "2" -> "0,02", "25" -> "0,25", "2500" -> "25,00", "123456" -> "1.234,56"
export function mascaraMoeda(valor) {
  const digitos = apenasDigitos(valor).replace(/^0+/, '').slice(0, 8);
  if (!digitos) return '';
  return (Number(digitos) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Hora no formato 24h: "18" -> "18", "1800" -> "18:00"
export function mascaraHora(valor) {
  const d = apenasDigitos(valor).slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

// ---------- Telefone ----------

export const apenasDigitos = (texto) => String(texto ?? '').replace(/\D/g, '');

export function mascaraTelefone(valor) {
  const d = apenasDigitos(valor).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

// ---------- Carrinho ----------

export const precoUnitario = (item) =>
  arredondar(item.precoBase + item.adicionais.reduce((acc, ad) => acc + ad.preco * ad.quantidade, 0));

export const totalItem = (item) => arredondar(precoUnitario(item) * item.quantidade);

export const contarItens = (carrinho) => carrinho.reduce((acc, item) => acc + item.quantidade, 0);

// Atualiza nomes e preços do carrinho salvo com o cardápio atual e
// remove o que saiu do cardápio.
export function sincronizarCarrinho(carrinho, produtos, adicionais, promocoes = []) {
  return carrinho
    .map((item) => {
      if (item.promocaoId) {
        const promo = promocoes.find((p) => p.id === item.promocaoId);
        if (!promo) return null; // promoção encerrada ou fora do dia
        return {
          ...item,
          nome: promo.nome,
          precoBase: promo.precoPor,
          precoDe: promo.precoDe,
          itensPromocao: promo.itens,
          adicionais: [],
          observacao: item.observacao || '',
        };
      }
      const produto = produtos.find((p) => p.id === item.produtoId);
      if (!produto) return null;
      const ads = produto.aceitaAdicionais
        ? (item.adicionais || [])
            .map((ad) => {
              const atual = adicionais.find((a) => a.id === ad.id);
              return atual ? { ...ad, nome: atual.nome, preco: atual.preco } : null;
            })
            .filter(Boolean)
        : [];
      return { ...item, nome: produto.nome, precoBase: produto.preco, adicionais: ads, observacao: item.observacao || '' };
    })
    .filter(Boolean);
}

// ---------- Pagamento ----------

export const PAGAMENTO_INICIAL = { multiplos: false, unicoId: null, trocoPara: '', valores: {} };

export function montarFormasPagamento(pagamento, total) {
  if (!pagamento.multiplos) {
    return pagamento.unicoId ? [{ idtipopgto: pagamento.unicoId, valor: total }] : [];
  }
  return Object.entries(pagamento.valores)
    .map(([id, texto]) => ({ idtipopgto: Number(id), valor: arredondar(parseMoeda(texto)) }))
    .filter((fp) => fp.valor > 0);
}

export function somaPagamentos(pagamento, total) {
  return arredondar(montarFormasPagamento(pagamento, total).reduce((acc, fp) => acc + fp.valor, 0));
}

export function trocoParaValor(pagamento, tipos) {
  if (pagamento.multiplos || !pagamento.trocoPara.trim()) return null;
  const tipo = tipos.find((t) => t.id === pagamento.unicoId);
  if (!tipo?.dinheiro) return null;
  const valor = parseMoeda(pagamento.trocoPara);
  return Number.isNaN(valor) ? null : arredondar(valor);
}

// Retorna a mensagem de erro, ou '' se estiver tudo certo
export function validarPagamento(pagamento, tipos, total) {
  if (!pagamento.multiplos) {
    if (!pagamento.unicoId) return 'Escolha uma forma de pagamento.';
    const tipo = tipos.find((t) => t.id === pagamento.unicoId);
    if (tipo?.dinheiro && pagamento.trocoPara.trim()) {
      const valor = parseMoeda(pagamento.trocoPara);
      if (Number.isNaN(valor)) return 'Digite o valor do troco só com números, por exemplo 100,00.';
      if (valor < total) return `O troco precisa ser para ${formatarMoeda(total)} ou mais.`;
    }
    return '';
  }

  if (montarFormasPagamento(pagamento, total).length === 0) {
    return 'Informe o valor de pelo menos uma forma de pagamento.';
  }
  const soma = somaPagamentos(pagamento, total);
  if (Math.abs(soma - total) > 0.009) {
    return `A soma dos pagamentos (${formatarMoeda(soma)}) precisa ser igual ao total (${formatarMoeda(total)}).`;
  }
  return '';
}

export function descreverPagamento(pagamento, tipos, total) {
  const nome = (id) => tipos.find((t) => t.id === id)?.descricao || 'Pagamento';
  if (!pagamento.multiplos) {
    if (!pagamento.unicoId) return '';
    const troco = trocoParaValor(pagamento, tipos);
    let texto = `${nome(pagamento.unicoId)}: ${formatarMoeda(total)}`;
    if (troco !== null && troco > total) {
      texto += `\nTroco para ${formatarMoeda(troco)} (levar ${formatarMoeda(troco - total)})`;
    }
    return texto;
  }
  return montarFormasPagamento(pagamento, total)
    .map((fp) => `${nome(fp.idtipopgto)}: ${formatarMoeda(fp.valor)}`)
    .join('\n');
}

// ---------- WhatsApp ----------

// Texto do pedido para mandar à filial. *texto* fica em negrito no WhatsApp.
// ---------- Forma de receber: entrega, retirada no balcão ou pedido na mesa ----------

// mesaToken: código do QR da mesa (só pede na mesa quem leu o QR Code que está nela)
export const RECEBIMENTO_INICIAL = { modo: 'entrega', mesa: null, mesaFixa: false, mesaToken: '' };

/** Textos da forma de receber, para o carrinho, a revisão e a mensagem do WhatsApp. */
export function descreverRecebimento(recebimento, cliente) {
  if (recebimento.modo === 'mesa') {
    return {
      titulo: `Mesa ${recebimento.mesa}`,
      detalhe: `Pedido feito na loja de ${cliente.cidade}`,
      rotuloTaxa: `Pedido na mesa ${recebimento.mesa}`,
    };
  }
  if (recebimento.modo === 'retirada') {
    return {
      titulo: 'Retirada no balcão',
      detalhe: `Retire na loja de ${cliente.cidade}`,
      rotuloTaxa: 'Retirada no balcão',
    };
  }
  return {
    titulo: 'Entrega',
    detalhe: `${enderecoComBairro(cliente)}, ${cliente.cidade}`,
    rotuloTaxa: `Entrega (${cliente.bairroNome || cliente.cidade})`,
  };
}

/**
 * Opções que o cliente pode escolher na loja da cidade (o painel liga e desliga).
 * A mesa não aparece aqui: só entra pelo QR Code que está na mesa.
 */
export function modosDaLoja(loja) {
  const modos = ['entrega'];
  if (loja?.permiteRetirada) modos.push('retirada');
  return modos;
}

export function montarMensagemWhatsapp({
  pedidoId,
  cliente,
  recebimento = RECEBIMENTO_INICIAL,
  carrinho,
  subtotal,
  taxaEntrega,
  total,
  descricaoPagamento,
}) {
  const linhas = [`*Pedido nº ${pedidoId} - Sanduba do Zé*`, ''];

  if (recebimento.modo === 'mesa') {
    linhas.push(`*MESA ${recebimento.mesa}* (${cliente.cidade})`);
    if (cliente.nome.trim()) linhas.push(`*Cliente:* ${cliente.nome}`);
  } else {
    linhas.push(`*Cliente:* ${cliente.nome}`);
    linhas.push(`*WhatsApp:* ${cliente.telefone}`);
    if (recebimento.modo === 'retirada') {
      linhas.push(`*RETIRADA NO BALCÃO* (${cliente.cidade})`);
    } else {
      linhas.push(`*Endereço:* ${enderecoComBairro(cliente)}, ${cliente.cidade}`);
      if (cliente.referencia) linhas.push(`*Referência:* ${cliente.referencia}`);
    }
  }

  linhas.push('', '*Itens:*');
  carrinho.forEach((item) => {
    linhas.push(`${item.quantidade}x ${item.promocaoId ? 'PROMOÇÃO ' : ''}${item.nome} - ${formatarMoeda(totalItem(item))}`);
    (item.itensPromocao || []).forEach((i) => linhas.push(`   - ${i.qtde * item.quantidade}x ${i.nome}`));
    item.adicionais.forEach((ad) => linhas.push(`   + ${ad.quantidade}x ${ad.nome}`));
    if (item.observacao) linhas.push(`   Obs.: ${item.observacao}`);
  });

  linhas.push('', `Subtotal: ${formatarMoeda(subtotal)}`);
  if (recebimento.modo === 'entrega') linhas.push(`Entrega: ${formatarMoeda(taxaEntrega)}`);
  linhas.push(`*Total: ${formatarMoeda(total)}*`);
  linhas.push('', '*Pagamento:*', descricaoPagamento);

  // toLocaleString usa espaço especial entre "R$" e o valor; trocamos por espaço comum
  return linhas.join('\n').replace(/\u00a0/g, ' ');
}

// https://wa.me/ abre o app direto na conversa no celular e o WhatsApp Web no computador
export function linkWhatsapp(numero, mensagem) {
  return `https://wa.me/${apenasDigitos(numero)}?text=${encodeURIComponent(mensagem)}`;
}

// ---------- Armazenamento local ----------

export function lerStorage(chave, padrao) {
  try {
    const valor = localStorage.getItem(chave);
    return valor ? JSON.parse(valor) : padrao;
  } catch {
    return padrao;
  }
}

export function salvarStorage(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* modo anônimo ou armazenamento cheio: segue sem salvar */
  }
}

// Localização salva pelo cliente: só vale para o endereço e a cidade em que foi salva
export function localizacaoDoEndereco(cliente) {
  const loc = cliente?.localizacao;
  if (!loc || typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') return null;
  if ((loc.endereco || '') !== (cliente.ruaNumero || '').trim() || (loc.cidade || '') !== (cliente.cidade || '')) return null;
  return loc;
}

export function linkMapa(latitude, longitude) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude.toFixed(6)},${longitude.toFixed(6)}`;
}


// ---------- Bairros com taxa própria (lista vem do PDV de cada loja) ----------

export const BAIRRO_FORA_DA_LISTA = 0;
export const NOME_FORA_DA_LISTA = 'Outro bairro';

/** A loja usa lista de bairros? (sem lista, a taxa padrão vale para todos) */
export const lojaTemBairros = (loja) => Boolean(loja?.bairros?.length);

/** Bairro escolhido pelo cliente na loja ({ id, nome, taxa }), ou null se nenhum válido. */
export function bairroEscolhido(loja, bairroId) {
  if (!lojaTemBairros(loja) || bairroId === '' || bairroId == null) return null;
  const id = Number(bairroId);
  if (id === BAIRRO_FORA_DA_LISTA) return { id, nome: NOME_FORA_DA_LISTA, taxa: loja.taxa };
  return loja.bairros.find((b) => b.id === id) || null;
}

/** Mantém o bairro salvo só se ainda existir na loja da cidade escolhida. */
export function ajustarBairro(cliente, lojas) {
  const loja = (lojas || []).find((l) => l.nome === cliente.cidade);
  const bairro = bairroEscolhido(loja, cliente.bairroId);
  if (bairro) return bairro.nome === cliente.bairroNome ? cliente : { ...cliente, bairroNome: bairro.nome };
  return cliente.bairroId === '' && !cliente.bairroNome ? cliente : { ...cliente, bairroId: '', bairroNome: '' };
}

/** "Rua 10, Setor Sul" (o bairro entra quando a loja usa a lista). */
export function enderecoComBairro(cliente) {
  const rua = (cliente.ruaNumero || '').trim();
  return cliente.bairroNome ? `${rua}, ${cliente.bairroNome}` : rua;
}
