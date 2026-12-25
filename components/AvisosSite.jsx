import { useEffect, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import { lerStorage, salvarStorage } from '../utils';

// Quadro de avisos da loja (cadastrado no painel, em Lojas › Avisos):
// - faixa: fica no topo até o cliente fechar;
// - janela: abre a cada visita ao site enquanto estiver no ar (uma vez por visita);
//   se vale para todas as lojas, abre logo ao carregar, antes de escolher a cidade.
const CHAVE_FECHADOS = 'avisosFechados';
const LIMITE = 60; // guarda só os últimos avisos fechados/vistos

function lembrar(chave, id) {
  const lista = lerStorage(chave, []);
  if (!Array.isArray(lista) || lista.includes(id)) return;
  salvarStorage(chave, [...lista, id].slice(-LIMITE));
}

/** Faixas no topo da página (o cliente pode fechar cada uma). */
export function FaixasAvisos({ loja }) {
  const [fechados, setFechados] = useState(() => lerStorage(CHAVE_FECHADOS, []));
  const faixas = (loja?.avisos || []).filter((a) => a.formato === 'faixa' && !fechados.includes(a.id));
  if (!faixas.length) return null;

  const fechar = (id) => {
    lembrar(CHAVE_FECHADOS, id);
    setFechados((f) => [...f, id]);
  };

  return (
    <div className="avisos-faixas">
      {faixas.map((a) => (
        <div key={a.id} className="aviso-faixa" role="status">
          <Megaphone size={20} className="aviso-faixa__icone" aria-hidden="true" />
          <div className="aviso-faixa__texto">
            <strong>{a.titulo}</strong>
            {a.texto && <p>{a.texto}</p>}
          </div>
          <button type="button" className="aviso-faixa__fechar" onClick={() => fechar(a.id)} aria-label="Fechar aviso">
            <X size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}

// Janelas já fechadas NESTA visita: ao abrir o site de novo, durante o período, o aviso aparece outra vez
const vistasNestaVisita = new Set();

/**
 * Avisos que valem para todas as lojas (o mesmo aviso, replicado, em todas as cidades):
 * aparecem logo ao carregar o site, antes de escolher a cidade.
 */
export function avisosDeTodasAsLojas(lojas) {
  if (!lojas?.length) return [];
  const [primeira, ...demais] = lojas;
  return (primeira.avisos || []).filter((a) => demais.every((l) => (l.avisos || []).some((b) => b.grupo === a.grupo)));
}

/** Janela (popup) com os avisos: abre a cada visita ao site enquanto o aviso estiver no ar. */
export function JanelaAviso({ avisos }) {
  const [aberta, setAberta] = useState(null);
  const janelas = (avisos || []).filter((a) => a.formato === 'janela');
  const naoVista = (a) => !vistasNestaVisita.has(a.grupo || a.id);

  // Ao carregar o site ou escolher a cidade, abre o primeiro aviso ainda não visto nesta visita
  const ids = janelas.map((a) => a.grupo || a.id).join('|');
  useEffect(() => {
    if (aberta) return;
    const proximo = janelas.find(naoVista);
    if (proximo) setAberta(proximo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  const fechar = () => {
    if (aberta) vistasNestaVisita.add(aberta.grupo || aberta.id);
    setAberta(janelas.find((a) => a !== aberta && naoVista(a)) || null);
  };

  // Fecha com Esc e não deixa a página rolar por trás
  useEffect(() => {
    if (!aberta) return undefined;
    const aoTeclar = (e) => e.key === 'Escape' && fechar();
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', aoTeclar);
    return () => {
      document.body.style.overflow = overflowAnterior;
      window.removeEventListener('keydown', aoTeclar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta]);

  if (!aberta) return null;

  return (
    <div className="aviso-janela__fundo" onClick={fechar} role="presentation">
      <div
        className="aviso-janela"
        role="dialog"
        aria-modal="true"
        aria-labelledby="aviso-janela-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aviso-janela__selo" aria-hidden="true">
          <Megaphone size={26} />
        </div>
        <h2 id="aviso-janela-titulo" className="aviso-janela__titulo">
          {aberta.titulo}
        </h2>
        {aberta.texto && <p className="aviso-janela__texto">{aberta.texto}</p>}
        <button type="button" className="btn-primario aviso-janela__ok" onClick={fechar} autoFocus>
          Entendi
        </button>
      </div>
    </div>
  );
}
