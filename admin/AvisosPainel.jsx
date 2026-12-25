import { useEffect, useState } from 'react';
import { Check, Copy, Megaphone, PanelTop, Plus, Trash2, X } from 'lucide-react';
import { excluirAviso, filiaisParaReplicar, listarAvisos, replicarAviso, salvarAviso } from './adminApi';

// Quadro de avisos do site: faixa no topo (o cliente fecha) ou janela que abre uma vez.
// Cada aviso pode ter período (aparece e some sozinho) e valer para todas ou algumas cidades.

const SITUACAO = {
  no_ar: { texto: 'No ar', classe: 'adm-tag--ok' },
  agendado: { texto: 'Agendado', classe: 'adm-tag--rota' },
  encerrado: { texto: 'Encerrado', classe: 'adm-tag--cinza' },
  desligado: { texto: 'Desligado', classe: 'adm-tag--cinza' },
};

const AVISO_NOVO = {
  id: null,
  titulo: '',
  texto: '',
  formato: 'janela',
  empresas: [],
  inicio: '',
  fim: '',
  ativo: true,
};

function dataCurta(iso) {
  if (!iso) return '';
  const [data, hora] = iso.split('T');
  const [a, m, d] = data.split('-');
  return `${d}/${m}${a !== String(new Date().getFullYear()) ? `/${a}` : ''} ${hora || ''}`.trim();
}

function resumoPeriodo(a) {
  if (a.inicio && a.fim) return `de ${dataCurta(a.inicio)} até ${dataCurta(a.fim)}`;
  if (a.inicio) return `a partir de ${dataCurta(a.inicio)}`;
  if (a.fim) return `até ${dataCurta(a.fim)}`;
  return 'sem data para sair';
}

function EditorAviso({ aviso, lojas, filiais, token, onSalvo, onExcluido, onCancelar, onSessaoExpirada }) {
  const [f, setF] = useState(() => ({ ...AVISO_NOVO, ...aviso, inicio: aviso?.inicio || '', fim: aviso?.fim || '' }));
  const [status, setStatus] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [destinos, setDestinos] = useState([]); // filiais marcadas para replicar
  const mudar = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));
  const id = f.id || 'novo';
  const todas = f.empresas.length === 0;

  const marcarCidade = (idempresa, marcado) =>
    setF((x) => {
      const lista = marcado ? [...x.empresas, idempresa] : x.empresas.filter((e) => e !== idempresa);
      // marcou todas = "todas as cidades" (inclui as que forem criadas depois)
      return { ...x, empresas: lista.length === lojas.length ? [] : lista };
    });

  const tratar = (err) => (err.status === 401 ? onSessaoExpirada() : setStatus({ tipo: 'erro', texto: err.message }));

  const corpo = () => ({
        id: f.id,
        titulo: f.titulo.trim(),
        texto: f.texto.trim(),
        formato: f.formato,
        empresas: f.empresas,
        inicio: f.inicio || null,
        fim: f.fim || null,
        ativo: f.ativo,
  });

  const salvar = async () => {
    if (f.titulo.trim().length < 2) {
      setStatus({ tipo: 'erro', texto: 'Escreva o título do aviso.' });
      return;
    }
    setOcupado(true);
    setStatus({ tipo: '', texto: '' });
    try {
      onSalvo(await salvarAviso(token, corpo()));
    } catch (err) {
      tratar(err);
    } finally {
      setOcupado(false);
    }
  };

  // Salva o que está na tela e copia para as lojas marcadas (replicar de novo atualiza as cópias)
  const replicar = async () => {
    if (!destinos.length) {
      setStatus({ tipo: 'erro', texto: 'Marque as lojas que vão receber o aviso.' });
      return;
    }
    if (f.titulo.trim().length < 2) {
      setStatus({ tipo: 'erro', texto: 'Escreva o título do aviso.' });
      return;
    }
    setOcupado(true);
    setStatus({ tipo: '', texto: '' });
    try {
      const salvo = await salvarAviso(token, corpo());
      const r = await replicarAviso(token, salvo.id, destinos);
      const partes = [];
      if (r.criados) partes.push(`${r.criados} ${r.criados === 1 ? 'loja nova' : 'lojas novas'}`);
      if (r.atualizados) partes.push(`${r.atualizados} ${r.atualizados === 1 ? 'cópia atualizada' : 'cópias atualizadas'}`);
      onSalvo(r.aviso, false);
      setStatus({ tipo: 'ok', texto: `Replicado: ${partes.join(' e ')}. Já vale no site.` });
    } catch (err) {
      tratar(err);
    } finally {
      setOcupado(false);
    }
  };

  const excluir = async () => {
    if (!window.confirm(`Excluir o aviso "${f.titulo}"?`)) return;
    // Aviso replicado: o administrador escolhe se apaga também nas outras lojas
    const todas =
      Boolean(aviso?.replicado && filiais?.length) &&
      window.confirm('Este aviso também está em outras lojas. Excluir de todas?\n\nOK = todas as lojas · Cancelar = só nesta');
    setOcupado(true);
    try {
      await excluirAviso(token, f.id, todas);
      onExcluido(f.id);
    } catch (err) {
      tratar(err);
      setOcupado(false);
    }
  };

  return (
    <div className="adm-editor adm-editor--loja adm-aviso">
      <div>
        <label htmlFor={`at-${id}`}>Título</label>
        <input
          id={`at-${id}`}
          maxLength={80}
          placeholder="Ex.: Recesso de fim de ano"
          value={f.titulo}
          onChange={(e) => mudar('titulo', e.target.value)}
        />
      </div>
      <div>
        <label htmlFor={`ax-${id}`}>Texto</label>
        <textarea
          id={`ax-${id}`}
          rows={3}
          maxLength={600}
          placeholder="Ex.: Estaremos fechados de 24/12 a 05/01. Voltamos dia 06/01. Boas festas!"
          value={f.texto}
          onChange={(e) => mudar('texto', e.target.value)}
        />
      </div>

      <fieldset className="adm-aviso__grupo">
        <legend>Como mostrar no site</legend>
        <div className="adm-aviso__formatos">
          <label className={`adm-aviso__formato ${f.formato === 'janela' ? 'adm-aviso__formato--ativo' : ''}`}>
            <input type="radio" name={`af-${id}`} checked={f.formato === 'janela'} onChange={() => mudar('formato', 'janela')} />
            <Megaphone size={18} aria-hidden="true" />
            <span>
              <strong>Janela</strong>
              <small>Abre na frente do site, uma vez para cada cliente. Chama mais atenção.</small>
            </span>
          </label>
          <label className={`adm-aviso__formato ${f.formato === 'faixa' ? 'adm-aviso__formato--ativo' : ''}`}>
            <input type="radio" name={`af-${id}`} checked={f.formato === 'faixa'} onChange={() => mudar('formato', 'faixa')} />
            <PanelTop size={18} aria-hidden="true" />
            <span>
              <strong>Faixa</strong>
              <small>Fica no topo da página até o cliente fechar.</small>
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset className="adm-aviso__grupo">
        <legend>Cidades</legend>
        <label className="adm-check">
          <input type="checkbox" checked={todas} onChange={(e) => mudar('empresas', e.target.checked ? [] : [lojas[0]?.idempresa].filter(Boolean))} />
          Todas as cidades desta filial
        </label>
        {!todas &&
          lojas.map((l) => (
            <label key={l.idempresa} className="adm-check adm-aviso__cidade">
              <input
                type="checkbox"
                checked={f.empresas.includes(l.idempresa)}
                onChange={(e) => marcarCidade(l.idempresa, e.target.checked)}
              />
              {l.cidade}
            </label>
          ))}
      </fieldset>

      <fieldset className="adm-aviso__grupo">
        <legend>Período</legend>
        <div className="adm-aviso__periodo">
          <div>
            <label htmlFor={`ai-${id}`}>Começa em</label>
            <input id={`ai-${id}`} type="datetime-local" value={f.inicio} onChange={(e) => mudar('inicio', e.target.value)} />
          </div>
          <div>
            <label htmlFor={`ae-${id}`}>Sai do ar em</label>
            <input id={`ae-${id}`} type="datetime-local" value={f.fim} onChange={(e) => mudar('fim', e.target.value)} />
          </div>
        </div>
        <p className="adm-dica">Vazio em "Começa em" = já. Vazio em "Sai do ar em" = fica até você desligar.</p>
      </fieldset>

      <label className="adm-check">
        <input type="checkbox" checked={f.ativo} onChange={(e) => mudar('ativo', e.target.checked)} />
        Aviso ligado
      </label>

      {filiais?.length > 0 && !f.id && (
        <p className="adm-dica">Depois de salvar, dá para replicar este aviso para as outras lojas.</p>
      )}
      {filiais?.length > 0 && f.id && (
        <fieldset className="adm-aviso__grupo adm-aviso__replicar">
          <legend>Replicar para outras lojas</legend>
          {filiais.map((fl) => (
            <label key={fl.filial} className="adm-check">
              <input
                type="checkbox"
                checked={destinos.includes(fl.filial)}
                onChange={(e) =>
                  setDestinos((d) => (e.target.checked ? [...d, fl.filial] : d.filter((x) => x !== fl.filial)))
                }
              />
              Filial {fl.filial}: {fl.cidades.join(', ')}
            </label>
          ))}
          <button type="button" className="adm-btn" onClick={replicar} disabled={ocupado || !destinos.length}>
            <Copy size={16} aria-hidden="true" /> Salvar e replicar
          </button>
          <p className="adm-dica">
            Copia título, texto, formato, período e se está ligado (nas outras lojas vale para todas as cidades).
            Depois de editar, replique de novo para atualizar as cópias. Se o aviso estiver em todas as lojas, a
            janela abre assim que o cliente entra no site, antes de escolher a cidade.
          </p>
        </fieldset>
      )}

      {status.texto && (
        <p className={status.tipo === 'erro' ? 'adm-erro' : 'adm-ok'} role="status">
          {status.texto}
        </p>
      )}

      <div className="adm-editor__acoes">
        {f.id && (
          <button type="button" className="adm-btn adm-btn--perigo adm-aviso__excluir" onClick={excluir} disabled={ocupado}>
            <Trash2 size={16} aria-hidden="true" /> Excluir
          </button>
        )}
        <button type="button" className="adm-btn" onClick={onCancelar} disabled={ocupado}>
          <X size={16} aria-hidden="true" /> Fechar
        </button>
        <button type="button" className="adm-btn adm-btn--primario" onClick={salvar} disabled={ocupado}>
          <Check size={16} aria-hidden="true" /> Salvar
        </button>
      </div>
    </div>
  );
}

export default function AvisosPainel({ token, lojas, onSessaoExpirada }) {
  const [avisos, setAvisos] = useState([]);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState(null); // id do aviso ou 'novo'
  const [filiais, setFiliais] = useState(null); // outras lojas (só o administrador replica)

  useEffect(() => {
    filiaisParaReplicar(token)
      .then(setFiliais)
      .catch(() => setFiliais(null)); // sem permissão: não mostra a opção de replicar
    listarAvisos(token)
      .then(setAvisos)
      .catch((err) => (err.status === 401 ? onSessaoExpirada() : setErro(err.message)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const nomeCidades = (a) =>
    !a.empresas.length
      ? 'todas as cidades'
      : lojas
          .filter((l) => a.empresas.includes(l.idempresa))
          .map((l) => l.cidade)
          .join(', ');

  const aoSalvar = (salvo, fecharEditor = true) => {
    setAvisos((lista) => {
      const existe = lista.some((a) => a.id === salvo.id);
      return existe ? lista.map((a) => (a.id === salvo.id ? salvo : a)) : [salvo, ...lista];
    });
    setAberto(fecharEditor ? null : salvo.id);
  };

  const editor = (aviso) => (
    <EditorAviso
      aviso={aviso}
      lojas={lojas}
      filiais={filiais}
      token={token}
      onSalvo={aoSalvar}
      onExcluido={(id) => {
        setAvisos((lista) => lista.filter((a) => a.id !== id));
        setAberto(null);
      }}
      onCancelar={() => setAberto(null)}
      onSessaoExpirada={onSessaoExpirada}
    />
  );

  return (
    <section className="adm-grupo">
      <h2>Quadro de avisos do site</h2>
      <p className="adm-suave adm-explica">
        Recados para os clientes: recesso, mudança de horário, entrega atrasada pela chuva… Aparecem como janela ou faixa
        no site, só no período que você escolher.
      </p>
      {erro && <p className="adm-erro">{erro}</p>}
      {(avisos.length > 0 || aberto === 'novo') && (
        <ul>
          {aberto === 'novo' && <li className="adm-item adm-item--aberto">{editor(null)}</li>}
          {avisos.map((a) => {
            const s = SITUACAO[a.situacao] || SITUACAO.desligado;
            return (
              <li key={a.id} className={`adm-item ${aberto === a.id ? 'adm-item--aberto' : ''}`}>
                <button
                  type="button"
                  className="adm-item__resumo"
                  onClick={() => setAberto(aberto === a.id ? null : a.id)}
                  aria-expanded={aberto === a.id}
                >
                  <div className="adm-foto adm-foto--icone">
                    {a.formato === 'janela' ? <Megaphone size={20} aria-hidden="true" /> : <PanelTop size={20} aria-hidden="true" />}
                  </div>
                  <div className="adm-item__texto">
                    <span className="adm-item__nome">{a.titulo}</span>
                    <span className="adm-suave">
                      {a.formato === 'janela' ? 'Janela' : 'Faixa'} · {nomeCidades(a)} · {resumoPeriodo(a)}
                    </span>
                    <span className="adm-tags">
                      <span className={`adm-tag ${s.classe}`}>{s.texto}</span>
                      {a.replicado && <span className="adm-tag adm-tag--cinza">Em outras lojas</span>}
                    </span>
                  </div>
                </button>
                {aberto === a.id && editor(a)}
              </li>
            );
          })}
        </ul>
      )}
      {aberto !== 'novo' && (
        <button type="button" className="adm-btn adm-adicionar" onClick={() => setAberto('novo')}>
          <Plus size={16} aria-hidden="true" /> Novo aviso
        </button>
      )}
    </section>
  );
}
