import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bike, Crosshair, Home, LocateFixed, MapPin, Navigation, Phone, Store, User, UtensilsCrossed } from 'lucide-react';
import logoImg from '../assets/logo.png';
import { buscarCliente } from '../api';
import {
  BAIRRO_FORA_DA_LISTA,
  apenasDigitos,
  bairroEscolhido,
  linkMapa,
  localizacaoDoEndereco,
  lojaTemBairros,
  mascaraTelefone,
} from '../utils';

const MODOS = {
  entrega: { nome: 'Entrega', Icone: Bike },
  retirada: { nome: 'Retirada', Icone: Store },
};

const TITULOS = {
  entrega: 'Onde vamos entregar?',
  retirada: 'Retirada no balcão',
  mesa: 'Pedido na mesa',
};

export default function Identificacao({
  cliente,
  setCliente,
  cidades,
  onEscolherCidade,
  recebimento,
  setRecebimento,
  modosDisponiveis = ['entrega'],
  onAvancar,
}) {
  const [buscando, setBuscando] = useState(false);
  const [localizando, setLocalizando] = useState(false);
  const [erroLocal, setErroLocal] = useState('');
  const localSalva = localizacaoDoEndereco(cliente);
  // Salvou a localização e depois mudou o endereço: a antiga não vale mais
  const localDesatualizada = Boolean(cliente.localizacao) && !localSalva;

  const salvarLocalizacao = () => {
    setErroLocal('');
    if (!cliente.ruaNumero.trim()) {
      setErroLocal('Preencha a rua e o número antes de salvar a localização.');
      return;
    }
    if (!navigator.geolocation) {
      setErroLocal('Este aparelho não informa a localização.');
      return;
    }
    setLocalizando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocalizando(false);
        setCliente((c) => ({
          ...c,
          localizacao: {
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            precisao: Math.round(pos.coords.accuracy || 0),
            endereco: c.ruaNumero.trim(),
            cidade: c.cidade,
          },
        }));
      },
      (err) => {
        setLocalizando(false);
        setErroLocal(
          err.code === 1
            ? 'O navegador bloqueou a localização. Toque no cadeado (ou nos 3 pontinhos) ao lado do endereço do site › Permissões › Localização › Permitir, e toque aqui de novo.'
            : err.code === 2
              ? 'A localização do celular está desligada. Ligue o GPS (Localização) nas configurações e toque aqui de novo.'
              : 'Não consegui pegar a localização agora. Tente de novo, de preferência fora de casa ou perto da janela.'
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  };

  const removerLocalizacao = () => {
    setErroLocal('');
    setCliente((c) => ({ ...c, localizacao: null }));
  };

  // Entregar em outro endereço: guarda o de casa e libera os campos para o novo (sem localização)
  const alternarOutroEndereco = (e) => {
    const marcado = e.target.checked;
    setErro('');
    setErroLocal('');
    setCliente((c) => {
      if (marcado) {
        const { ruaNumero, referencia, bairroId, bairroNome, localizacao } = c;
        return {
          ...c,
          outroEndereco: true,
          enderecoCasa: { ruaNumero, referencia, bairroId, bairroNome, localizacao: localizacao || null },
          ruaNumero: '',
          referencia: '',
          bairroId: '',
          bairroNome: '',
          localizacao: null,
        };
      }
      return { ...c, ...(c.enderecoCasa || {}), outroEndereco: false, enderecoCasa: null };
    });
  };

  // Não conseguiu salvar a localização: pode seguir sem ela (referência passa a ser obrigatória)
  const seguirSemLocalizacao = () => {
    setErroLocal('');
    setCliente((c) => ({ ...c, semLocalizacao: true }));
  };
  const loja = cidades.find((c) => c.nome === cliente.cidade);
  const modo = recebimento.modo;
  const naMesa = modo === 'mesa';
  const escolherModo = (novo) => {
    setErro('');
    // Sair da mesa ("Não estou na loja") ou trocar entre entrega e retirada; mesa só pelo QR Code
    setRecebimento((r) => ({ ...r, modo: novo, mesa: null, mesaFixa: false, mesaToken: '' }));
  };
  const [erro, setErro] = useState('');
  const ultimaBusca = useRef('');

  const atualizar = (campo) => (e) => setCliente((c) => ({ ...c, [campo]: e.target.value }));

  // Bairro (lojas com lista de bairros): define a taxa de entrega
  const usaBairros = modo === 'entrega' && lojaTemBairros(loja);
  const outroEndereco = modo === 'entrega' && Boolean(cliente.outroEndereco);
  // Sem localização (outro endereço ou não conseguiu salvar): a referência vira obrigatória
  const semLocal = modo === 'entrega' && !localSalva && (outroEndereco || Boolean(cliente.semLocalizacao));
  const bairro = bairroEscolhido(loja, cliente.bairroId);
  const escolherBairro = (e) => {
    const valor = e.target.value;
    const achado = bairroEscolhido(loja, valor);
    setCliente((c) => ({ ...c, bairroId: achado ? achado.id : '', bairroNome: achado ? achado.nome : '' }));
  };

  const alterarTelefone = async (e) => {
    const telefone = mascaraTelefone(e.target.value);
    setCliente((c) => ({ ...c, telefone }));

    const digitos = apenasDigitos(telefone);
    if (digitos.length !== 11 || digitos === ultimaBusca.current) return;
    ultimaBusca.current = digitos;

    setBuscando(true);
    try {
      const achado = await buscarCliente(digitos);
      if (!achado) return;
      // Só preenche campos vazios, e só se o número não mudou durante a busca
      setCliente((c) => {
        if (apenasDigitos(c.telefone) !== digitos) return c;
        const preencherEndereco = !c.ruaNumero.trim() && achado.ruaNumero;
        const cidadeValida = cidades.some((cid) => cid.nome === achado.cidade);
        const cidadeFinal = preencherEndereco && cidadeValida ? achado.cidade : c.cidade;
        // Bairro do último pedido, se ainda existir na loja dessa cidade
        const bairroSalvo =
          c.bairroId === '' || c.bairroId == null
            ? bairroEscolhido(cidades.find((cid) => cid.nome === cidadeFinal), achado.bairroId)
            : null;
        return {
          ...c,
          ...(bairroSalvo ? { bairroId: bairroSalvo.id, bairroNome: bairroSalvo.nome } : {}),
          nome: c.nome.trim() ? c.nome : achado.nome || '',
          ruaNumero: preencherEndereco ? achado.ruaNumero : c.ruaNumero,
          referencia: preencherEndereco && !c.referencia.trim() ? achado.referencia || '' : c.referencia,
          cidade: cidadeFinal,
        };
      });
    } catch {
      /* sem cadastro ou servidor indisponível: o cliente preenche à mão */
    } finally {
      if (ultimaBusca.current === digitos) setBuscando(false);
    }
  };

  // Campo com problema: fica com a borda vermelha e recebe o foco até ser corrigido
  const [campoErro, setCampoErro] = useState('');
  const valorNoErro = useRef(null);
  const valores = {
    cidades: `${cliente.cidade}|${recebimento.mesa || ''}`,
    telefone: cliente.telefone,
    nome: cliente.nome,
    bairro: String(cliente.bairroId ?? ''),
    rua: cliente.ruaNumero,
    referencia: cliente.referencia,
    localizacao: `${localSalva ? 'ok' : ''}|${cliente.semLocalizacao ? 'sem' : ''}|${cliente.outroEndereco ? 'outro' : ''}`,
  };
  const valorDoCampo = valores[campoErro];

  const falhar = (campo, mensagem) => {
    setErro(mensagem);
    setCampoErro(campo);
    valorNoErro.current = valores[campo]; // o vermelho sai quando esse valor mudar
    setTimeout(() => {
      const el = document.getElementById(campo);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (['INPUT', 'SELECT'].includes(el.tagName)) el.focus({ preventScroll: true });
    }, 0);
  };

  // Mexeu no campo marcado: tira o vermelho e a mensagem
  useEffect(() => {
    if (campoErro && valorDoCampo !== valorNoErro.current) {
      setCampoErro('');
      setErro('');
    }
  }, [campoErro, valorDoCampo]);

  const comErro = (campo) => (campoErro === campo ? ' input--erro' : '');

  const avancar = (e) => {
    e.preventDefault();
    const digitos = apenasDigitos(cliente.telefone);
    if (!cliente.cidade) {
      falhar('cidades', 'Escolha sua cidade.');
      return;
    }
    if (naMesa && !(recebimento.mesa >= 1 && recebimento.mesa <= (loja?.mesas || 0))) {
      falhar('cidades', 'Escolha o número da sua mesa.');
      return;
    }
    // Na mesa o WhatsApp é opcional (só para acompanhar); se digitar, tem que estar completo
    if ((!naMesa || digitos.length > 0) && digitos.length !== 11) {
      falhar('telefone', 'Digite o WhatsApp completo com DDD, por exemplo (62) 99999-9999.');
      return;
    }
    if (!naMesa && cliente.nome.trim().length < 2) {
      falhar('nome', 'Digite seu nome.');
      return;
    }
    if (usaBairros && !bairro) {
      falhar('bairro', 'Escolha o seu bairro.');
      return;
    }
    if (modo === 'entrega' && cliente.ruaNumero.trim().length < 3) {
      falhar('rua', 'Digite a rua e o número para a entrega.');
      return;
    }
    if (semLocal && cliente.referencia.trim().length < 5) {
      falhar('referencia', 'Sem a localização, o ponto de referência é obrigatório: ajuda o entregador a achar o endereço.');
      return;
    }
    // Entrega: a localização do endereço é obrigatória (o entregador vai direto ao ponto),
    // menos para outro endereço ou para quem tentou e não conseguiu salvar
    if (modo === 'entrega' && !localSalva && !semLocal) {
      falhar(
        'localizacao',
        localDesatualizada
          ? 'Você mudou o endereço: toque em "Salvar a localização do meu endereço" de novo.'
          : 'Toque em "Salvar a localização do meu endereço" para continuar.'
      );
      return;
    }
    setErro('');
    setCampoErro('');
    onAvancar();
  };

  return (
    <section className="card card--estreito">
      <div className="identificacao__topo">
        <img
          src={logoImg}
          alt="Logo do Sanduba do Zé"
          className="identificacao__logo"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <h2 className="titulo-secao">{loja ? TITULOS[modo] : 'Como você quer seu pedido?'}</h2>
        <p className="texto-suave">
          {naMesa && loja
            ? 'Peça daqui mesmo: o pedido vai direto para o caixa da loja.'
            : 'Seus dados ficam salvos no seu aparelho para o próximo pedido.'}
        </p>
      </div>

      <form onSubmit={avancar} className="formulario" noValidate>
        {recebimento.mesaFixa && loja && (
          <div className="mesa-fixa" role="status">
            <UtensilsCrossed size={22} aria-hidden="true" />
            <div>
              <strong>Mesa {recebimento.mesa}</strong>
              <span>Sanduba do Zé · {loja.nome}</span>
            </div>
            <button type="button" className="mesa-fixa__sair" onClick={() => escolherModo('entrega')}>
              Não estou na loja
            </button>
          </div>
        )}

        {!recebimento.mesaFixa && (
        <fieldset className="campo">
          <legend className="campo__rotulo">Cidade</legend>
          <div id="cidades" className={`cidades${campoErro === 'cidades' ? ' cidades--erro' : ''}`}>
            {cidades.map((c) => (
              <button
                key={c.nome}
                type="button"
                className={`cidade-btn ${cliente.cidade === c.nome ? 'cidade-btn--ativa' : ''}`}
                aria-pressed={cliente.cidade === c.nome}
                onClick={() => onEscolherCidade(c.nome)}
              >
                <span>{c.nome}</span>
                {!c.aberta && <small className="cidade-btn__fechado">Fechado agora</small>}
              </button>
            ))}
          </div>
        </fieldset>
        )}

        {loja && !recebimento.mesaFixa && modosDisponiveis.length > 1 && (
          <fieldset className="campo">
            <legend className="campo__rotulo">Como você quer receber?</legend>
            <div className="modos" role="radiogroup">
              {modosDisponiveis.map((id) => {
                const { nome, Icone } = MODOS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={modo === id}
                    className={`modo-btn ${modo === id ? 'modo-btn--ativo' : ''}`}
                    onClick={() => escolherModo(id)}
                  >
                    <Icone size={20} aria-hidden="true" />
                    <span>{nome}</span>
                  </button>
                );
              })}
            </div>
            {modo === 'retirada' && (
              <p className="modo-info">Retire no balcão da loja de {loja.nome}. Sem taxa de entrega.</p>
            )}
          </fieldset>
        )}

        <div className="campo">
          <label className="campo__rotulo" htmlFor="telefone">
            WhatsApp {naMesa && <span className="campo__opcional">(opcional, para acompanhar o pedido)</span>}
            {buscando && <span className="campo__status">buscando seu cadastro…</span>}
          </label>
          <div className="campo__input-wrap">
            <Phone size={18} className="campo__icone" aria-hidden="true" />
            <input
              id="telefone"
              className={`input input--icone${comErro('telefone')}`}
              aria-invalid={campoErro === 'telefone' || undefined}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="(62) 99999-9999"
              value={cliente.telefone}
              onChange={alterarTelefone}
            />
          </div>
        </div>

        <div className="campo">
          <label className="campo__rotulo" htmlFor="nome">
            Seu nome {naMesa && <span className="campo__opcional">(opcional)</span>}
          </label>
          <div className="campo__input-wrap">
            <User size={18} className="campo__icone" aria-hidden="true" />
            <input
              id="nome"
              className={`input input--icone${comErro('nome')}`}
              aria-invalid={campoErro === 'nome' || undefined}
              type="text"
              autoComplete="name"
              placeholder="Nome completo"
              maxLength={200}
              value={cliente.nome}
              onChange={atualizar('nome')}
            />
          </div>
        </div>

        {modo === 'entrega' && (
        <>
        <label className="outro-endereco">
          <input type="checkbox" checked={outroEndereco} onChange={alternarOutroEndereco} />
          <span>
            <strong>Entregar em outro endereço</strong>
            <small>Vai receber em outro lugar (trabalho, casa de parente…)? Não precisa da localização.</small>
          </span>
        </label>

        {usaBairros && (
          <div className="campo">
            <label className="campo__rotulo" htmlFor="bairro">Bairro</label>
            <div className="campo__input-wrap">
              <Home size={18} className="campo__icone" aria-hidden="true" />
              <select
                id="bairro"
                className={`input input--icone input--select ${bairro ? '' : 'input--vazio'}${comErro('bairro')}`}
                aria-invalid={campoErro === 'bairro' || undefined}
                value={bairro ? String(bairro.id) : ''}
                onChange={escolherBairro}
              >
                <option value="">Escolha o seu bairro</option>
                {loja.bairros.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nome}
                  </option>
                ))}
                <option value={BAIRRO_FORA_DA_LISTA}>Meu bairro não está na lista</option>
              </select>
            </div>
          </div>
        )}

        <div className="campo">
          <label className="campo__rotulo" htmlFor="rua">Rua e número</label>
          <div className="campo__input-wrap">
            <MapPin size={18} className="campo__icone" aria-hidden="true" />
            <input
              id="rua"
              className={`input input--icone${comErro('rua')}`}
              aria-invalid={campoErro === 'rua' || undefined}
              type="text"
              autoComplete="street-address"
              placeholder="Ex.: Rua 10, Qd 5, Lt 2, Setor Central"
              maxLength={350}
              value={cliente.ruaNumero}
              onChange={atualizar('ruaNumero')}
            />
          </div>
        </div>

        <div className="campo">
          <label className="campo__rotulo" htmlFor="referencia">
            Ponto de referência{' '}
            {semLocal ? (
              <span className="campo__opcional">(obrigatório sem a localização)</span>
            ) : (
              <span className="campo__opcional">(opcional)</span>
            )}
          </label>
          <div className="campo__input-wrap">
            <Navigation size={18} className="campo__icone" aria-hidden="true" />
            <input
              id="referencia"
              className={`input input--icone${comErro('referencia')}`}
              aria-invalid={campoErro === 'referencia' || undefined}
              type="text"
              placeholder="Ex.: casa azul ao lado da igreja"
              maxLength={250}
              value={cliente.referencia}
              onChange={atualizar('referencia')}
            />
          </div>
        </div>

        {/* Localização do endereço: ajuda o entregador a chegar (abre no mapa) */}
        {!outroEndereco && (
        <div
          id="localizacao"
          className={`localizacao ${localSalva ? 'localizacao--salva' : ''}${campoErro === 'localizacao' ? ' localizacao--erro' : ''}`}
        >
          {localSalva ? (
            <>
              <p className="localizacao__titulo">
                <LocateFixed size={18} aria-hidden="true" /> Localização salva
              </p>
              <p className="localizacao__texto">
                O entregador vai direto ao ponto
                {localSalva.precisao ? ` (precisão de ${localSalva.precisao} m)` : ''}.
                {localSalva.precisao > 150 && ' A precisão está baixa: se puder, salve de novo do lado de fora.'}
              </p>
              <div className="localizacao__acoes">
                <a href={linkMapa(localSalva.latitude, localSalva.longitude)} target="_blank" rel="noopener noreferrer">
                  Ver no mapa
                </a>
                <button type="button" className="link-botao" onClick={salvarLocalizacao} disabled={localizando}>
                  {localizando ? 'Atualizando…' : 'Atualizar'}
                </button>
                <button type="button" className="link-botao" onClick={removerLocalizacao}>
                  Remover
                </button>
              </div>
            </>
          ) : (
            <>
              <button type="button" className="btn-localizacao" onClick={salvarLocalizacao} disabled={localizando}>
                <Crosshair size={18} aria-hidden="true" />
                {localizando ? 'Pegando sua localização…' : 'Salvar a localização do meu endereço'}
              </button>
              <p className="localizacao__texto">
                {cliente.semLocalizacao
                  ? 'Seguindo sem a localização: capriche no ponto de referência. Se conseguir, toque acima para salvar.'
                  : localDesatualizada
                    ? 'Você mudou o endereço: salve a localização de novo (estando no endereço).'
                    : 'Obrigatório para entrega. Salve estando no endereço: o entregador vai direto ao ponto.'}
              </p>
            </>
          )}
          {erroLocal && <p className="erro-inline" role="alert">{erroLocal}</p>}
          {erroLocal && !localSalva && !cliente.semLocalizacao && (
            <button type="button" className="link-botao localizacao__pular" onClick={seguirSemLocalizacao}>
              Não consegui, continuar sem a localização
            </button>
          )}
        </div>
        )}
        </>
        )}

        {erro && <p className="erro-inline" role="alert">{erro}</p>}

        <button type="submit" className="btn-primario">
          Ver cardápio <ArrowRight size={18} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
