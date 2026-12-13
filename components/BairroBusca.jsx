import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Home } from 'lucide-react';
import { BAIRRO_FORA_DA_LISTA } from '../utils';

const semAcento = (t) =>
  (t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[-.,'/()]/g, ' ') // "Arco-Íris" acha com "arco iris"
    .replace(/\s+/g, ' ')
    .trim();

const TEXTO_FORA = 'Meu bairro não está na lista';

/**
 * Campo de bairro: a pessoa digita e o site sugere os bairros da lista (sem ligar para acento).
 * Só vale o bairro escolhido na lista (é ele que define a taxa); "Meu bairro não está na lista"
 * fica sempre no fim das sugestões.
 */
export default function BairroBusca({ bairros, selecionado, onEscolher, erro, id = 'bairro' }) {
  const [texto, setTexto] = useState(selecionado?.nome || '');
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(0);
  const listaRef = useRef(null);
  const idLista = useId();
  const limpouDigitando = useRef(false);

  // Bairro trocado por fora (cadastro, outro endereço, troca de cidade): mostra o nome dele
  useEffect(() => {
    if (limpouDigitando.current) {
      limpouDigitando.current = false; // foi a própria digitação: mantém o texto
      return;
    }
    setTexto(selecionado ? (selecionado.id === BAIRRO_FORA_DA_LISTA ? TEXTO_FORA : selecionado.nome) : '');
  }, [selecionado?.id, selecionado?.nome]); // eslint-disable-line react-hooks/exhaustive-deps

  const busca = semAcento(texto);
  const mostrandoEscolhido = selecionado && texto === (selecionado.id === BAIRRO_FORA_DA_LISTA ? TEXTO_FORA : selecionado.nome);

  // Sugestões: começa com o texto > alguma palavra começa com ele > contém
  const sugestoes = useMemo(() => {
    const lista = (bairros || []).map((b) => ({ ...b, chave: semAcento(b.nome) }));
    if (!busca || mostrandoEscolhido) return lista;
    const pontos = (b) => {
      if (b.chave.startsWith(busca)) return 0;
      if (b.chave.split(' ').some((p) => p.startsWith(busca))) return 1;
      return b.chave.includes(busca) ? 2 : 9;
    };
    return lista
      .map((b) => ({ ...b, pontos: pontos(b) }))
      .filter((b) => b.pontos < 9)
      .sort((a, b) => a.pontos - b.pontos || a.chave.localeCompare(b.chave));
  }, [bairros, busca, mostrandoEscolhido]);

  const opcoes = [...sugestoes, { id: BAIRRO_FORA_DA_LISTA, nome: TEXTO_FORA, fora: true }];

  useEffect(() => setDestaque(0), [busca]);

  // Mantém a opção destacada visível ao usar as setas
  useEffect(() => {
    const el = listaRef.current?.querySelectorAll('[role="option"]')[destaque];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [destaque, aberto]);

  const escolher = (opcao) => {
    onEscolher(opcao ? opcao.id : '');
    setTexto(opcao ? opcao.nome : '');
    setAberto(false);
  };

  const digitar = (e) => {
    setTexto(e.target.value);
    setAberto(true);
    if (selecionado) {
      limpouDigitando.current = true;
      onEscolher(''); // mudou o texto: precisa escolher de novo
    }
  };

  // Saiu do campo: se o texto é exatamente um bairro da lista, já escolhe
  const sair = () => {
    setAberto(false);
    if (selecionado || !busca) return;
    const exato = (bairros || []).filter((b) => semAcento(b.nome) === busca);
    if (exato.length === 1) escolher(exato[0]);
  };

  const teclar = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!aberto) {
        setAberto(true);
        return;
      }
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      setDestaque((d) => (d + passo + opcoes.length) % opcoes.length);
    } else if (e.key === 'Enter' && aberto) {
      e.preventDefault(); // não envia o formulário: escolhe a sugestão
      // Sem nenhum bairro parecido, o Enter não escolhe "fora da lista" sozinho
      if (sugestoes.length > 0 || destaque === opcoes.length - 1 && !busca) escolher(opcoes[destaque]);
    } else if (e.key === 'Escape') {
      setAberto(false);
    }
  };

  return (
    <div className="bairro-busca">
      <div className="campo__input-wrap">
        <Home size={18} className="campo__icone" aria-hidden="true" />
        <input
          id={id}
          className={`input input--icone${erro ? ' input--erro' : ''}`}
          type="text"
          role="combobox"
          aria-expanded={aberto}
          aria-controls={idLista}
          aria-autocomplete="list"
          aria-invalid={erro || undefined}
          autoComplete="off"
          placeholder="Digite ou escolha o seu bairro"
          maxLength={100}
          value={texto}
          onChange={digitar}
          onFocus={(e) => {
            setAberto(true);
            if (mostrandoEscolhido) e.target.select(); // facilita trocar
          }}
          onClick={() => setAberto(true)}
          onBlur={sair}
          onKeyDown={teclar}
        />
      </div>
      {aberto && (
        <ul className="bairro-busca__lista" id={idLista} role="listbox" ref={listaRef}>
          {sugestoes.length === 0 && <li className="bairro-busca__vazio">Nenhum bairro com esse nome.</li>}
          {opcoes.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={selecionado?.id === o.id}
              className={`bairro-busca__opcao${i === destaque ? ' bairro-busca__opcao--destaque' : ''}${
                o.fora ? ' bairro-busca__opcao--fora' : ''
              }${selecionado?.id === o.id ? ' bairro-busca__opcao--escolhida' : ''}`}
              onMouseDown={(e) => e.preventDefault()} // não tira o foco antes de escolher
              onMouseEnter={() => setDestaque(i)}
              onClick={() => escolher(o)}
            >
              {o.nome}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

