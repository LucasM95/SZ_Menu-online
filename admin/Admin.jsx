import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ClipboardList, EyeOff, Link2, Store, ImageOff, LogOut, Pencil, Search, Tag, Trash2, Upload, UtensilsCrossed, X } from 'lucide-react';
import { carregarEmpresas } from '../api';
import { formatarMoeda, fotoUrl } from '../utils';
import {
  entrar,
  enviarFoto,
  enviarFotoPromocao,
  lerSessao,
  listarProdutos,
  listarPromocoes,
  prepararImagem,
  removerFoto,
  removerFotoPromocao,
  salvarGrupo,
  salvarProduto,
  mostrarProduto,
  verUnidadeMae,
  vincularProduto,
  vincularAutomatico,
  mostrarPromocao,
  criarSenhaPrimeiroAcesso,
  salvarPromocao,
  salvarSessao,
} from './adminApi';
import Pedidos from './Pedidos';
import Lojas from './Lojas';
import './admin.css';

// Nome do PDV em maiúsculas vira o texto sugerido: "X-TUDO" -> "X-tudo"
const sugestaoNome = (t) => (t && t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t || '');

// ---------------------------------------------------------------- Login

// Primeiro acesso do entregador: cria a nova senha antes de entrar no painel
function NovaSenha({ troca, onEntrar, onVoltar }) {
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    if (nova.trim().length < 4) {
      setErro('A senha precisa ter pelo menos 4 caracteres.');
      return;
    }
    if (nova !== confirmacao) {
      setErro('As duas senhas não são iguais.');
      return;
    }
    setEnviando(true);
    setErro('');
    try {
      onEntrar(await criarSenhaPrimeiroAcesso(troca.tokenTroca, nova, confirmacao));
    } catch (err) {
      if (err.status === 401) onVoltar(err.message);
      else setErro(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="adm-login">
      <form className="adm-login__card" onSubmit={enviar} noValidate>
        <h1>Crie sua nova senha</h1>
        <p className="adm-suave">
          Olá, {troca.nome}! Este é seu primeiro acesso. Crie uma senha só sua: ela também passa a valer no PDV.
        </p>

        <label htmlFor="adm-nova-senha">Nova senha</label>
        <input
          id="adm-nova-senha"
          type={mostrar ? 'text' : 'password'}
          autoComplete="new-password"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          autoFocus
        />

        <label htmlFor="adm-confirma-senha">Repita a nova senha</label>
        <input
          id="adm-confirma-senha"
          type={mostrar ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirmacao}
          onChange={(e) => setConfirmacao(e.target.value)}
        />

        <label className="adm-check">
          <input type="checkbox" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} />
          Mostrar a senha
        </label>

        {erro && <p className="adm-erro" role="alert">{erro}</p>}

        <button type="submit" className="adm-btn adm-btn--primario" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Salvar e entrar'}
        </button>
        <button type="button" className="adm-link" onClick={() => onVoltar('')}>
          Voltar
        </button>
      </form>
    </main>
  );
}

function Login({ onEntrar }) {
  const [filiais, setFiliais] = useState([]);
  const [filial, setFilial] = useState('');
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [troca, setTroca] = useState(null); // primeiro acesso: { tokenTroca, nome }

  useEffect(() => {
    carregarEmpresas()
      .then((cidades) => {
        // Uma opção por filial, com as cidades que ela atende
        const mapa = new Map();
        cidades.forEach((c) => mapa.set(c.filial, [...(mapa.get(c.filial) || []), c.nome]));
        const lista = [...mapa.entries()].sort((a, b) => a[0] - b[0]).map(([f, nomes]) => ({ filial: f, nomes }));
        setFiliais(lista);
        if (lista.length === 1) setFilial(String(lista[0].filial));
      })
      .catch((e) => setErro(e.message));
  }, []);

  const enviar = async (e) => {
    e.preventDefault();
    if (!filial || !login.trim() || !senha) {
      setErro('Preencha a loja, o usuário e a senha.');
      return;
    }
    setEnviando(true);
    setErro('');
    try {
      const r = await entrar(Number(filial), login.trim(), senha);
      if (r.trocarSenha) {
        setTroca(r); // primeiro acesso do entregador: cria a nova senha antes de entrar
        setSenha('');
      } else {
        onEntrar(r);
      }
    } catch (err) {
      setErro(err.message);
      setSenha('');
    } finally {
      setEnviando(false);
    }
  };

  if (troca) {
    return (
      <NovaSenha
        troca={troca}
        onEntrar={onEntrar}
        onVoltar={(mensagem) => {
          setTroca(null);
          setErro(mensagem);
        }}
      />
    );
  }

  return (
    <main className="adm-login">
      <form className="adm-login__card" onSubmit={enviar} noValidate>
        <h1>Painel do cardápio</h1>
        <p className="adm-suave">Entre com o mesmo usuário e senha do PDV.</p>

        <label htmlFor="adm-filial">Loja</label>
        <select id="adm-filial" value={filial} onChange={(e) => setFilial(e.target.value)}>
          <option value="">Selecione…</option>
          {filiais.map((f) => (
            <option key={f.filial} value={f.filial}>
              Filial {f.filial}: {f.nomes.join(', ')}
            </option>
          ))}
        </select>

        <label htmlFor="adm-login">Usuário</label>
        <input id="adm-login" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} />

        <label htmlFor="adm-senha">Senha</label>
        <input
          id="adm-senha"
          type="password"
          autoComplete="current-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />

        {erro && <p className="adm-erro" role="alert">{erro}</p>}

        <button type="submit" className="adm-btn adm-btn--primario" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}

// ---------------------------------------------------------------- Editor (produto ou promoção)

// tipo "produto": nome, descrição, seção, ordem, visível e foto
// tipo "promocao": nome, descrição, ordem, visível e foto
// Escolha do produto da unidade mãe (outras lojas): usa nome, descrição, foto e seção dele
function VinculoMae({ item, mae, token, onVinculado, onSessaoExpirada }) {
  const [valor, setValor] = useState(item.vinculo ?? '');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const opcoes = useMemo(
    () => [...mae.produtos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [mae.produtos]
  );

  const mudar = async (e) => {
    const novo = e.target.value === '' ? null : Number(e.target.value);
    setValor(novo ?? '');
    setOcupado(true);
    setErro('');
    try {
      await vincularProduto(token, item.codproduto, novo);
      onVinculado();
    } catch (err) {
      setValor(item.vinculo ?? '');
      if (err.status === 401) onSessaoExpirada();
      else setErro(err.message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className={`adm-vinculo ${item.vinculo ? 'adm-vinculo--on' : ''}`}>
      <label htmlFor={`vinc-${item.codproduto}`}>
        <Link2 size={15} aria-hidden="true" /> Usar foto e descrição de {mae.cidadeMae}
      </label>
      <select id={`vinc-${item.codproduto}`} value={valor} disabled={ocupado} onChange={mudar}>
        <option value="">Não vincular (usar os dados desta loja)</option>
        {opcoes.map((p) => (
          <option key={p.codproduto} value={p.codproduto}>
            {p.nome}
            {p.foto ? '' : ' (sem foto)'} · PDV: {p.nomePdv}
          </option>
        ))}
      </select>
      {item.vinculo ? (
        <p className="adm-dica">
          Nome, descrição, foto e seção vêm de {mae.cidadeMae}: mudou lá, muda aqui. Preço, ordem, "mostrar no site" e
          "só na mesa" continuam desta loja.
        </p>
      ) : (
        <p className="adm-dica">Escolha o mesmo produto de {mae.cidadeMae} para não precisar subir foto e descrição de novo.</p>
      )}
      {erro && <p className="adm-erro">{erro}</p>}
    </div>
  );
}

function Editor({ tipo, item, token, onSalvo, onFechar, onSessaoExpirada, mae = null, onVinculado }) {
  const ehPromo = tipo === 'promocao';
  const herdado = !ehPromo && Boolean(item.vinculo); // vinculado à unidade mãe
  const id = ehPromo ? item.idpromocao : item.codproduto;
  const [form, setForm] = useState({
    nome: item.nome,
    descricao: item.descricao,
    secao: item.secao || '',
    ordem: item.ordem ?? '',
    visivel: item.visivel,
    ...(ehPromo ? {} : { soMesa: Boolean(item.soMesa) }),
  });
  const [foto, setFoto] = useState(item.foto);
  const [status, setStatus] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const arquivoRef = useRef(null);

  const api = ehPromo
    ? { salvar: salvarPromocao, enviar: enviarFotoPromocao, remover: removerFotoPromocao }
    : { salvar: salvarProduto, enviar: enviarFoto, remover: removerFoto };

  const campo = (nome) => (e) =>
    setForm((f) => ({ ...f, [nome]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const tratarErro = (err) => {
    if (err.status === 401) onSessaoExpirada();
    else setStatus({ tipo: 'erro', texto: err.message });
  };

  const salvar = async () => {
    setOcupado(true);
    setStatus({ tipo: '', texto: '' });
    try {
      const dados = { ...form, ordem: form.ordem === '' ? null : Number(form.ordem) };
      if (ehPromo) delete dados.secao;
      await api.salvar(token, id, dados);
      onSalvo({ ...dados, foto });
      setStatus({ tipo: 'ok', texto: 'Salvo! Já aparece no cardápio.' });
    } catch (err) {
      tratarErro(err);
    } finally {
      setOcupado(false);
    }
  };

  const trocarFoto = async (e) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setOcupado(true);
    setStatus({ tipo: '', texto: 'Enviando foto…' });
    try {
      const imagem = await prepararImagem(arquivo);
      const r = await api.enviar(token, id, imagem);
      setFoto(r.foto);
      onSalvo({ foto: r.foto });
      setStatus({ tipo: 'ok', texto: `Foto atualizada (${r.tamanhoKb} KB).` });
    } catch (err) {
      tratarErro(err);
    } finally {
      setOcupado(false);
    }
  };

  const tirarFoto = async () => {
    if (!window.confirm(ehPromo ? 'Remover a foto desta promoção?' : 'Remover a foto deste produto?')) return;
    setOcupado(true);
    try {
      await api.remover(token, id);
      setFoto(null);
      onSalvo({ foto: null });
      setStatus({ tipo: 'ok', texto: 'Foto removida.' });
    } catch (err) {
      tratarErro(err);
    } finally {
      setOcupado(false);
    }
  };

  // Promoção sem foto própria usa a do primeiro lanche do combo
  const fotoExibida = foto || (ehPromo ? item.fotoAutomatica : null);
  const pfx = `${tipo}-${id}`;

  return (
    <div className="adm-editor">
      {!ehPromo && mae && !mae.ehMae && mae.produtos.length > 0 && (
        <VinculoMae item={item} mae={mae} token={token} onVinculado={onVinculado} onSessaoExpirada={onSessaoExpirada} />
      )}
      <div className="adm-editor__foto">
        <div className="adm-foto adm-foto--grande">
          {fotoUrl(fotoExibida) ? <img src={fotoUrl(fotoExibida)} alt="" /> : <ImageOff size={28} aria-hidden="true" />}
        </div>
        {ehPromo && !foto && item.fotoAutomatica && (
          <p className="adm-dica">Sem foto própria: o site usa a foto do primeiro lanche do combo.</p>
        )}
        <input ref={arquivoRef} type="file" accept="image/*" hidden onChange={trocarFoto} />
        {!herdado && (
        <button type="button" className="adm-btn" onClick={() => arquivoRef.current?.click()} disabled={ocupado}>
          <Upload size={16} aria-hidden="true" /> {foto ? 'Trocar foto' : 'Enviar foto'}
        </button>
        )}
        {foto && !herdado && (
          <button type="button" className="adm-btn adm-btn--perigo" onClick={tirarFoto} disabled={ocupado}>
            <Trash2 size={16} aria-hidden="true" /> Remover
          </button>
        )}
        <p className="adm-dica">Dica: PNG com fundo transparente fica mais bonito no fundo escuro do cardápio.</p>
      </div>

      <div className="adm-editor__campos">
        <label htmlFor={`n-${pfx}`}>Nome no site</label>
        <input
          id={`n-${pfx}`}
          value={form.nome}
          maxLength={150}
          placeholder={sugestaoNome(item.nomePdv)}
          onChange={campo('nome')}
          disabled={herdado}
        />

        <label htmlFor={`d-${pfx}`}>{ehPromo ? 'Chamada da promoção' : 'Descrição (ingredientes)'}</label>
        <textarea
          id={`d-${pfx}`}
          rows={3}
          maxLength={ehPromo ? 300 : 500}
          value={form.descricao}
          disabled={herdado}
          placeholder={
            ehPromo
              ? `Vazio mostra os itens: ${item.itens || 'itens do combo'}`
              : 'Ex.: Pão, hambúrguer 150g, cheddar, bacon e molho do Zé'
          }
          onChange={campo('descricao')}
        />

        <div className={ehPromo ? 'adm-linha adm-linha--so-ordem' : 'adm-linha'}>
          {!ehPromo && (
            <div>
              <label htmlFor={`s-${pfx}`}>Seção</label>
              <input
                id={`s-${pfx}`}
                value={form.secao}
                maxLength={60}
                placeholder="Ex.: Artesanais"
                list="adm-secoes"
                onChange={campo('secao')}
                disabled={herdado}
              />
            </div>
          )}
          <div className="adm-linha__ordem">
            <label htmlFor={`o-${pfx}`}>{ehPromo ? 'Ordem na faixa' : 'Ordem'}</label>
            <input
              id={`o-${pfx}`}
              type="number"
              inputMode="numeric"
              min="0"
              value={form.ordem}
              onChange={campo('ordem')}
            />
          </div>
        </div>

        <label className="adm-check">
          <input type="checkbox" checked={form.visivel} onChange={campo('visivel')} />
          Mostrar no cardápio online
        </label>

        {!ehPromo && (
          <label className="adm-check">
            <input type="checkbox" checked={form.soMesa} onChange={campo('soMesa')} />
            Só para pedido na mesa (não aparece na entrega nem na retirada)
          </label>
        )}
        {!ehPromo && item.grupoSoMesa && (
          <p className="adm-dica">O grupo deste produto inteiro já está marcado como só na mesa.</p>
        )}

        {status.texto && (
          <p className={status.tipo === 'erro' ? 'adm-erro' : 'adm-ok'} role="status">
            {status.texto}
          </p>
        )}

        <div className="adm-editor__acoes">
          <button type="button" className="adm-btn" onClick={onFechar} disabled={ocupado}>
            <X size={16} aria-hidden="true" /> Fechar
          </button>
          <button type="button" className="adm-btn adm-btn--primario" onClick={salvar} disabled={ocupado}>
            <Check size={16} aria-hidden="true" /> Salvar
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Aba de promoções

// Checkbox "No site" na própria linha: marcado = aparece no cardápio, desmarcado = escondido
function CheckNoSite({ marcado, salvando, onMudar, rotulo }) {
  return (
    <label className={`adm-nosite ${marcado ? 'adm-nosite--on' : ''}`} title={marcado ? 'Aparece no site (desmarque para esconder)' : 'Escondido do site (marque para mostrar)'}>
      <input
        type="checkbox"
        checked={marcado}
        disabled={salvando}
        onChange={(e) => onMudar(e.target.checked)}
        aria-label={`${rotulo}: mostrar no site`}
      />
      <span>No site</span>
    </label>
  );
}

function ListaPromocoes({ token, onSessaoExpirada }) {
  const [promos, setPromos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aberta, setAberta] = useState(null);

  useEffect(() => {
    listarPromocoes(token)
      .then(setPromos)
      .catch((err) => (err.status === 401 ? onSessaoExpirada() : setErro(err.message)))
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const atualizar = (id, mudancas) =>
    setPromos((lista) => lista.map((p) => (p.idpromocao === id ? { ...p, ...mudancas } : p)));

  // Checkbox "No site": muda na hora e recarrega a situação (no site / fora do dia...)
  const [salvandoVis, setSalvandoVis] = useState(null);
  const mudarVisivel = async (id, visivel) => {
    setSalvandoVis(id);
    atualizar(id, { visivel });
    try {
      await mostrarPromocao(token, id, visivel);
      setPromos(await listarPromocoes(token));
    } catch (err) {
      atualizar(id, { visivel: !visivel });
      if (err.status === 401) onSessaoExpirada();
      else setErro(err.message);
    } finally {
      setSalvandoVis(null);
    }
  };

  if (carregando) return <p className="adm-suave">Carregando promoções…</p>;
  if (erro) return <p className="adm-erro">{erro}</p>;
  if (promos.length === 0) {
    return <p className="adm-suave">Nenhuma promoção desta loja chegou do PDV ainda.</p>;
  }

  return (
    <section className="adm-grupo">
      <p className="adm-suave adm-explica">
        Preço, itens, dias e datas vêm do PDV. Aqui você ajusta como a promoção aparece no site.
      </p>
      <ul>
        {promos.map((p) => {
          const foto = p.foto || p.fotoAutomatica;
          return (
            <li key={p.idpromocao} className={`adm-item ${aberta === p.idpromocao ? 'adm-item--aberto' : ''} ${p.visivel ? '' : 'adm-item--escondido'}`}>
              <div className="adm-item__linha">
              <button
                type="button"
                className="adm-item__resumo"
                onClick={() => setAberta(aberta === p.idpromocao ? null : p.idpromocao)}
                aria-expanded={aberta === p.idpromocao}
              >
                <div className="adm-foto">
                  {fotoUrl(foto) ? <img src={fotoUrl(foto)} alt="" loading="lazy" /> : <ImageOff size={18} aria-hidden="true" />}
                </div>
                <div className="adm-item__texto">
                  <span className="adm-item__nome">{p.nome || sugestaoNome(p.nomePdv)}</span>
                  <span className="adm-suave">
                    #{p.idpromocao} · {p.itens || 'sem itens'}
                  </span>
                  <span className="adm-suave">
                    {p.precoDe != null && <s>{formatarMoeda(p.precoDe)}</s>} {p.precoPor != null && formatarMoeda(p.precoPor)} · {p.dias}
                  </span>
                  <span className="adm-tags">
                    <span className={`adm-tag ${p.noSite ? 'adm-tag--ok' : 'adm-tag--cinza'}`}>{p.situacao}</span>
                    {!p.foto && <span className="adm-tag adm-tag--aviso">Sem foto própria</span>}
                  </span>
                </div>
                <Pencil size={16} className="adm-item__icone" aria-hidden="true" />
              </button>
              <CheckNoSite
                marcado={p.visivel !== false}
                salvando={salvandoVis === p.idpromocao}
                onMudar={(v) => mudarVisivel(p.idpromocao, v)}
                rotulo={p.nome || p.nomePdv}
              />
              </div>

              {aberta === p.idpromocao && (
                <Editor
                  tipo="promocao"
                  item={p}
                  token={token}
                  onSalvo={(m) => atualizar(p.idpromocao, m)}
                  onFechar={() => setAberta(null)}
                  onSessaoExpirada={onSessaoExpirada}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Lista de produtos

const FILTROS = [
  { id: 'todos', nome: 'Todos', teste: () => true },
  { id: 'semfoto', nome: 'Sem foto', teste: (p) => !p.foto && !p.adicional },
  { id: 'semdesc', nome: 'Sem descrição', teste: (p) => !p.descricao && !p.adicional },
  { id: 'escondidos', nome: 'Escondidos', teste: (p) => !p.visivel },
];

function Painel({ sessao, onSair }) {
  const podeCardapio = Boolean(sessao.permissoes?.cardapio);
  const [aba, setAba] = useState('pedidos');
  const [produtos, setProdutos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [aberto, setAberto] = useState(null);

  const sessaoExpirada = () => onSair('Sua sessão expirou. Entre novamente.');

  // Unidade mãe (Guapó): as outras lojas vinculam os produtos e aproveitam foto e descrição
  const [mae, setMae] = useState(null);
  const [vinculando, setVinculando] = useState(false);
  const [resultadoVinculo, setResultadoVinculo] = useState(null);

  const recarregarProdutos = () =>
    listarProdutos(sessao.token)
      .then(setProdutos)
      .catch((err) => (err.status === 401 ? sessaoExpirada() : setErro(err.message)));

  useEffect(() => {
    if (!podeCardapio) return;
    listarProdutos(sessao.token)
      .then(setProdutos)
      .catch((err) => (err.status === 401 ? sessaoExpirada() : setErro(err.message)))
      .finally(() => setCarregando(false));
    verUnidadeMae(sessao.token)
      .then(setMae)
      .catch(() => setMae(null)); // sem a unidade mãe: só não mostra a opção
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao.token]);

  const vincularTudo = async () => {
    if (!window.confirm(`Vincular a ${mae.cidadeMae} todos os produtos desta loja com o mesmo nome no PDV?`)) return;
    setVinculando(true);
    try {
      setResultadoVinculo(await vincularAutomatico(sessao.token));
      await recarregarProdutos();
    } catch (err) {
      if (err.status === 401) sessaoExpirada();
      else setErro(err.message);
    } finally {
      setVinculando(false);
    }
  };

  const secoes = useMemo(() => [...new Set(produtos.map((p) => p.secao).filter(Boolean))].sort(), [produtos]);

  const grupos = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const teste = FILTROS.find((f) => f.id === filtro).teste;
    const mapa = new Map();
    produtos
      .filter(teste)
      .filter((p) => !termo || `${p.nome} ${p.nomePdv} ${p.codproduto}`.toLowerCase().includes(termo))
      .forEach((p) => mapa.set(p.grupo, [...(mapa.get(p.grupo) || []), p]));
    return [...mapa.entries()];
  }, [produtos, busca, filtro]);

  const atualizar = (cod, mudancas) =>
    setProdutos((lista) => lista.map((p) => (p.codproduto === cod ? { ...p, ...mudancas } : p)));

  // Checkbox "No site": mostra/esconde na hora; se falhar, volta como estava
  const [salvandoVis, setSalvandoVis] = useState(null);
  const mudarVisivel = async (cod, visivel) => {
    setSalvandoVis(cod);
    atualizar(cod, { visivel });
    try {
      await mostrarProduto(sessao.token, cod, visivel);
    } catch (err) {
      atualizar(cod, { visivel: !visivel });
      if (err.status === 401) sessaoExpirada();
      else setErro(err.message);
    } finally {
      setSalvandoVis(null);
    }
  };

  // Grupo inteiro "só na mesa" (ex.: cervejas)
  const [salvandoGrupo, setSalvandoGrupo] = useState(null);
  const marcarGrupo = async (grupoId, soMesa) => {
    setSalvandoGrupo(grupoId);
    try {
      await salvarGrupo(sessao.token, grupoId, soMesa);
      setProdutos((lista) => lista.map((p) => (p.grupoId === grupoId ? { ...p, grupoSoMesa: soMesa } : p)));
    } catch (err) {
      if (err.status === 401) sessaoExpirada();
      else setErro(err.message);
    } finally {
      setSalvandoGrupo(null);
    }
  };

  const contagem = (id) => produtos.filter(FILTROS.find((f) => f.id === id).teste).length;

  return (
    <div className="adm">
      <header className="adm-topo">
        <div>
          <strong>Painel do cardápio</strong>
          <span className="adm-suave">
            Filial {sessao.filial} · {sessao.nome}
          </span>
        </div>
        <button type="button" className="adm-btn" onClick={() => onSair('')}>
          <LogOut size={16} aria-hidden="true" /> Sair
        </button>
      </header>

      <main className="adm-conteudo">
        <nav className="adm-abas" aria-label="Seções do painel">
          {[
            { id: 'pedidos', nome: 'Pedidos', Icone: ClipboardList, mostrar: true },
            { id: 'produtos', nome: 'Produtos', Icone: UtensilsCrossed, mostrar: podeCardapio },
            { id: 'promocoes', nome: 'Promoções', Icone: Tag, mostrar: podeCardapio },
            { id: 'lojas', nome: 'Lojas', Icone: Store, mostrar: podeCardapio },
          ]
            .filter((a) => a.mostrar)
            .map(({ id, nome, Icone }) => (
              <button
                key={id}
                type="button"
                className={`adm-aba ${aba === id ? 'adm-aba--ativa' : ''}`}
                aria-pressed={aba === id}
                onClick={() => setAba(id)}
              >
                <Icone size={16} aria-hidden="true" /> {nome}
              </button>
            ))}
        </nav>

        {aba === 'pedidos' ? (
          <Pedidos token={sessao.token} permissoes={sessao.permissoes} onSessaoExpirada={sessaoExpirada} />
        ) : aba === 'lojas' ? (
          <Lojas token={sessao.token} filial={sessao.filial} onSessaoExpirada={sessaoExpirada} />
        ) : aba === 'promocoes' ? (
          <ListaPromocoes token={sessao.token} onSessaoExpirada={sessaoExpirada} />
        ) : (
        <>
        <div className="adm-barra">
          <div className="adm-busca">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              placeholder="Buscar por nome ou código"
              aria-label="Buscar produto"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div className="adm-filtros" role="group" aria-label="Filtrar produtos">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`adm-filtro ${filtro === f.id ? 'adm-filtro--ativo' : ''}`}
                aria-pressed={filtro === f.id}
                onClick={() => setFiltro(f.id)}
              >
                {f.nome} <span>{contagem(f.id)}</span>
              </button>
            ))}
          </div>
        </div>

        <datalist id="adm-secoes">
          {secoes.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        {mae && !mae.ehMae && mae.produtos.length > 0 && produtos.length > 0 && (
          <section className="adm-mae">
            <div className="adm-mae__topo">
              <Link2 size={18} aria-hidden="true" />
              <strong>Fotos e descrições de {mae.cidadeMae}</strong>
              <span className="adm-mae__conta">
                {produtos.filter((p) => p.vinculo).length} de {produtos.length} produtos vinculados
              </span>
            </div>
            <p className="adm-dica">
              Produto vinculado usa o nome, a descrição, a foto e a seção de {mae.cidadeMae} (a unidade mãe). Para vincular um
              produto, abra-o e escolha o par em "Usar foto e descrição de {mae.cidadeMae}".
            </p>
            <button type="button" className="adm-btn adm-btn--primario" disabled={vinculando} onClick={vincularTudo}>
              {vinculando ? 'Vinculando…' : 'Vincular automaticamente pelo nome do PDV'}
            </button>
            {resultadoVinculo && (
              <div className="adm-mae__resultado" role="status">
                <p>
                  <strong>{resultadoVinculo.vinculados} vinculado(s) agora</strong>
                  {resultadoVinculo.jaVinculados > 0 && ` · ${resultadoVinculo.jaVinculados} já estavam`}
                  {resultadoVinculo.semPar.length > 0 && ` · ${resultadoVinculo.semPar.length} sem par com o mesmo nome:`}
                </p>
                {resultadoVinculo.semPar.length > 0 && (
                  <p className="adm-suave">
                    {resultadoVinculo.semPar.map((p) => p.nomePdv).join(', ')}. Abra cada um e escolha o par à mão.
                  </p>
                )}
                <button type="button" className="adm-link" onClick={() => setResultadoVinculo(null)}>
                  Fechar
                </button>
              </div>
            )}
          </section>
        )}

        {carregando && <p className="adm-suave">Carregando produtos…</p>}
        {erro && <p className="adm-erro">{erro}</p>}
        {!carregando && !erro && grupos.length === 0 && <p className="adm-suave">Nenhum produto encontrado.</p>}

        {grupos.map(([grupo, itens]) => (
          <section key={grupo} className="adm-grupo">
            <div className="adm-grupo__cab">
              <h2>{sugestaoNome(grupo)}</h2>
              {itens[0]?.grupoId != null && !itens[0].adicional && (
                <label className="adm-check adm-grupo__mesa" title="Todos os produtos deste grupo só aparecem para pedido na mesa">
                  <input
                    type="checkbox"
                    checked={Boolean(itens[0].grupoSoMesa)}
                    disabled={salvandoGrupo === itens[0].grupoId}
                    onChange={(e) => marcarGrupo(itens[0].grupoId, e.target.checked)}
                  />
                  Grupo só na mesa
                </label>
              )}
            </div>
            <ul>
              {itens.map((p) => (
                <li key={p.codproduto} className={`adm-item ${aberto === p.codproduto ? 'adm-item--aberto' : ''} ${p.visivel ? '' : 'adm-item--escondido'}`}>
                  <div className="adm-item__linha">
                  <button
                    type="button"
                    className="adm-item__resumo"
                    onClick={() => setAberto(aberto === p.codproduto ? null : p.codproduto)}
                    aria-expanded={aberto === p.codproduto}
                  >
                    <div className="adm-foto">
                      {fotoUrl(p.foto) ? (
                        <img src={fotoUrl(p.foto)} alt="" loading="lazy" />
                      ) : (
                        <ImageOff size={18} aria-hidden="true" />
                      )}
                    </div>
                    <div className="adm-item__texto">
                      <span className="adm-item__nome">{p.nome || sugestaoNome(p.nomePdv)}</span>
                      <span className="adm-suave">
                        #{p.codproduto} · {p.nomePdv}
                        {p.preco != null && ` · ${formatarMoeda(p.preco)}`}
                      </span>
                      <span className="adm-tags">
                        {!p.visivel && (
                          <span className="adm-tag adm-tag--cinza">
                            <EyeOff size={12} aria-hidden="true" /> Escondido
                          </span>
                        )}
                        {p.vinculo && mae && (
                          <span className="adm-tag adm-tag--vinculo">
                            <Link2 size={12} aria-hidden="true" /> De {mae.cidadeMae}
                          </span>
                        )}
                        {p.usadoPorLojas > 0 && (
                          <span className="adm-tag adm-tag--vinculo">
                            Usado em {p.usadoPorLojas} loja{p.usadoPorLojas > 1 ? 's' : ''}
                          </span>
                        )}
                        {p.adicional && <span className="adm-tag">Adicional</span>}
                        {(p.soMesa || p.grupoSoMesa) && <span className="adm-tag adm-tag--mesa">Só na mesa</span>}
                        {p.secao && <span className="adm-tag">{p.secao}</span>}
                        {!p.descricao && !p.adicional && <span className="adm-tag adm-tag--aviso">Sem descrição</span>}
                      </span>
                    </div>
                    <Pencil size={16} className="adm-item__icone" aria-hidden="true" />
                  </button>
                  <CheckNoSite
                    marcado={p.visivel}
                    salvando={salvandoVis === p.codproduto}
                    onMudar={(v) => mudarVisivel(p.codproduto, v)}
                    rotulo={p.nome || p.nomePdv}
                  />
                  </div>

                  {aberto === p.codproduto && (
                    <Editor
                      key={`${p.codproduto}-${p.vinculo ?? ''}`} // vinculou/desvinculou: recarrega os campos
                      tipo="produto"
                      item={p}
                      token={sessao.token}
                      onSalvo={(m) => atualizar(p.codproduto, m)}
                      onFechar={() => setAberto(null)}
                      onSessaoExpirada={sessaoExpirada}
                      mae={mae}
                      onVinculado={recarregarProdutos}
                    />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        </>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------- Página

export default function Admin() {
  // Sessão salva antes da aba Pedidos não tem as permissões: pede login de novo
  const [sessao, setSessao] = useState(() => {
    const s = lerSessao();
    return s?.permissoes ? s : null;
  });
  const [aviso, setAviso] = useState('');

  // Página discreta: fora dos buscadores e com título próprio
  useEffect(() => {
    document.title = 'Painel · Sanduba do Zé';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const entrarNoPainel = (dados) => {
    salvarSessao(dados);
    setSessao(dados);
    setAviso('');
  };

  const sair = (mensagem) => {
    salvarSessao(null);
    setSessao(null);
    setAviso(mensagem);
  };

  if (!sessao) {
    return (
      <>
        {aviso && <p className="adm-aviso-topo">{aviso}</p>}
        <Login onEntrar={entrarNoPainel} />
      </>
    );
  }
  return <Painel sessao={sessao} onSair={sair} />;
}
