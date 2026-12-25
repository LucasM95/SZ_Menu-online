import { request } from '../api';

const CHAVE = 'sdz-admin';

// Sessão só desta aba: fecha a aba, sai do painel
export function lerSessao() {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE)) || null;
  } catch {
    return null;
  }
}

export function salvarSessao(sessao) {
  try {
    if (sessao) sessionStorage.setItem(CHAVE, JSON.stringify(sessao));
    else sessionStorage.removeItem(CHAVE);
  } catch {
    /* navegador sem armazenamento: segue só na memória */
  }
}

export const entrar = (filial, login, senha) =>
  request('/admin/login', { method: 'POST', body: { filial, login, senha } });

export const listarProdutos = (token) => request('/admin/produtos', { token });

export const salvarProduto = (token, cod, dados) =>
  request(`/admin/produtos/${cod}`, { method: 'PUT', body: dados, token });

export const enviarFoto = (token, cod, imagem) =>
  request(`/admin/produtos/${cod}/foto`, { method: 'POST', body: { imagem }, token });

export const removerFoto = (token, cod) => request(`/admin/produtos/${cod}/foto`, { method: 'DELETE', token });

// Reduz a foto no próprio aparelho antes de enviar (upload mais rápido no 4G).
// PNG mantém a transparência; o resto vira JPEG. O servidor converte para WebP.
export function prepararImagem(arquivo, ladoMax = 1600) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onerror = () => reject(new Error('Não consegui ler o arquivo.'));
    leitor.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Esse arquivo não parece ser uma imagem.'));
      img.onload = () => {
        const escala = Math.min(1, ladoMax / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const png = arquivo.type === 'image/png' || arquivo.type === 'image/webp';
        resolve(canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9));
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

export const listarPromocoes = (token) => request('/admin/promocoes', { token });

export const salvarPromocao = (token, id, dados) =>
  request(`/admin/promocoes/${id}`, { method: 'PUT', body: dados, token });

export const enviarFotoPromocao = (token, id, imagem) =>
  request(`/admin/promocoes/${id}/foto`, { method: 'POST', body: { imagem }, token });

export const removerFotoPromocao = (token, id) => request(`/admin/promocoes/${id}/foto`, { method: 'DELETE', token });

export const listarPedidos = (token) => request('/admin/pedidos', { token });

export const mudarStatusPedido = (token, id, status) =>
  request(`/admin/pedidos/${id}/status`, { method: 'PUT', body: { status }, token });

export const saidaPorQrCode = (token, codigo) =>
  request('/admin/pedidos/qrcode', { method: 'POST', body: { codigo }, token });

export const listarLojas = (token) => request('/admin/empresas', { token });

// Quadro de avisos do site (faixa ou janela)
export const listarAvisos = (token) => request('/admin/avisos', { token });
export const salvarAviso = (token, aviso) =>
  aviso.id
    ? request(`/admin/avisos/${aviso.id}`, { method: 'PUT', body: aviso, token })
    : request('/admin/avisos', { method: 'POST', body: aviso, token });
export const excluirAviso = (token, id, todas = false) =>
  request(`/admin/avisos/${id}${todas ? '?todas=true' : ''}`, { method: 'DELETE', token });
export const filiaisParaReplicar = (token) => request('/admin/avisos/filiais', { token });
export const replicarAviso = (token, id, filiais) =>
  request(`/admin/avisos/${id}/replicar`, { method: 'POST', body: { filiais }, token });

export const salvarLoja = (token, loja) =>
  loja.idempresa
    ? request(`/admin/empresas/${loja.idempresa}`, { method: 'PUT', body: loja, token })
    : request('/admin/empresas', { method: 'POST', body: loja, token });

export const situacaoIntegracao = (token) => request('/admin/integracao', { token });

export const gerarChaveIntegracao = (token) => request('/admin/integracao/chave', { method: 'POST', token });

export const consultarChaveIntegracao = (token) => request('/admin/integracao/chave', { token });

export const linksDasMesas = (token, idempresa) => request(`/admin/empresas/${idempresa}/mesas`, { token });

// Grupo do PDV "só na mesa": todos os produtos dele saem da entrega e da retirada
export const salvarGrupo = (token, idgrupo, soMesa) =>
  request(`/admin/grupos/${idgrupo}`, { method: 'PUT', body: { soMesa }, token });

// Vários pedidos de uma vez (tipoacesso 1 e 3): "Baixado" ou "Em rota de entrega"
export const mudarStatusLote = (token, ids, status) =>
  request('/admin/pedidos/status-lote', { method: 'POST', body: { ids, status }, token });

// Entregador digita o número da comanda: o servidor descobre se é pedido do site ou do caixa
export const saidaPorNumero = (token, numero) =>
  request('/admin/pedidos/saida-numero', { method: 'POST', body: { numero }, token });

// Entregador: pedidos do caixa (PDV) que ele leu e ainda não foram baixados
export const pedidosCaixaLidos = (token) => request('/admin/pedidos/caixa-lidos', { token });

// Primeiro acesso do entregador: cria a nova senha (token provisório do login)
export const criarSenhaPrimeiroAcesso = (tokenTroca, novaSenha, confirmacao) =>
  request('/admin/senha/primeiro-acesso', { method: 'POST', body: { novaSenha, confirmacao }, token: tokenTroca });

// Pix automático (Woovi): AppID da loja (só administrador)
export const verPixConfig = (token) => request('/admin/pix', { token });
export const salvarPixConfig = (token, appId, ativo) => request('/admin/pix', { method: 'PUT', body: { appId, ativo }, token });
export const removerPixConfig = (token) => request('/admin/pix', { method: 'DELETE', token });

// Checkbox "No site" da lista: mostra ou esconde sem abrir o editor
export const mostrarProduto = (token, codproduto, visivel) =>
  request(`/admin/produtos/${codproduto}/visivel`, { method: 'PUT', body: { visivel }, token });
export const mostrarPromocao = (token, idpromocao, visivel) =>
  request(`/admin/promocoes/${idpromocao}/visivel`, { method: 'PUT', body: { visivel }, token });

// Unidade mãe (Guapó): as outras lojas aproveitam nome, descrição, foto e seção dos produtos dela
export const verUnidadeMae = (token) => request('/admin/vinculo/mae', { token });
export const vincularProduto = (token, codproduto, codMae) =>
  request(`/admin/produtos/${codproduto}/vinculo`, { method: 'PUT', body: { codMae }, token });
export const vincularAutomatico = (token) => request('/admin/vinculo/automatico', { method: 'POST', token });
