# Truss Intelligence — Landing page

Experiência cinematográfica em uma única página: Vite + JavaScript modular + GSAP/ScrollTrigger.

## Rodar localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # gera /dist para publicação
npm run preview    # serve o /dist localmente
```

**Live Server (VS Code) também funciona**: abra a pasta do projeto como raiz do workspace e use "Go Live" no `index.html`.
Os estilos e o logo são referenciados direto no HTML, e o GSAP é resolvido pelo import map a partir de `node_modules/` —
por isso rode `npm install` uma vez antes.

## Contato

Tudo fica no ambiente do servidor, nunca no repositório. Para rodar aqui, copie `.env.example` para `.env` e preencha; o
`npm run dev` sobe a página e o servidor juntos. Mudou o `.env`, reinicie. Com o `.env` na pasta, não use o Live Server: ele
entrega qualquer arquivo dela a quem estiver na mesma rede, e não atende o formulário.

| Variável | Para quê |
| --- | --- |
| `SITE_EMAIL`, `SITE_TELEFONE`, `SITE_WHATSAPP`, `SITE_INSTAGRAM`, `SITE_LINKEDIN`, `SITE_FACEBOOK` | canais mostrados no fim da página; o que ficar vazio não aparece |
| `MAILERSEND_API_KEY` | chave de uma conta **só desta página**; com conta dividida, abuso aqui gasta a cota do produto |
| `CONTATO_EMAIL` | quem recebe os pedidos do formulário; não aparece na página |
| `CONTATO_REMETENTE` | remetente, num domínio com SPF, DKIM e DMARC publicados |

O formulário envia para `/api/contato`, atendido pelo `servidor.mjs`, que manda um e-mail pelo MailerSend. Sem as três últimas
variáveis, a página avisa que o envio não está ativo; nunca simula um envio. Se o envio falhar e houver WhatsApp, ela oferece a
mensagem pronta por lá. Limites: 5 envios por hora por visitante e 30 por dia no total.

## Publicar

A página vai ao ar pela imagem do `Dockerfile` (nginx sem root e o `servidor.mjs`). `deploy/landing.yaml` diz o que ela pede ao cluster.
Os testes, os números medidos e o que falta para publicar estão em `docs/release.md`.

```bash
bash ferramentas/gate.sh          # monta e testa o último commit: servidor, segurança e 100 visitas ao mesmo tempo
bash ferramentas/varredura.sh     # segredo no histórico e falha conhecida na imagem
bash ferramentas/carga.sh         # 100 visitantes por 5 min, com o contêiner preso ao que o manifesto pede
```

## Estrutura

```
index.html                 estrutura semântica e textos das seções
assets/Logo-PNG.png        logo oficial (original, sem alterações)
assets/logo.webp           o mesmo logo, pixel a pixel, menor: é o que a página baixa
.env.example               modelo dos contatos e das chaves
servidor.mjs               formulário e canais de contato
src/content.js             dados (etapas, módulos, valores, dados demonstrativos)
src/components/truck.js    ilustração vetorial do caminhão (hero, ecossistema, estrada)
src/components/icons.js    ícones de traço
src/sections/render.js     renderização das partes repetidas a partir dos dados
src/motion/animations.js   cenas GSAP (desktop completo, mobile simplificado, nada com movimento reduzido)
src/ui/                    navegação, contato, partículas
src/styles/                tokens/base e estilos por seção
```

## Recursos interativos (`src/features/`)

| Recurso | Arquivo | O que faz |
| --- | --- | --- |
| Lente técnica (assinatura) | `xray.js` | No hero, revela o desenho técnico do veículo sob o cursor; em telas de toque faz uma varredura única |
| Simulador de etapas | `simulator.js` | O visitante informa os tempos da própria oficina e vê onde o tempo se concentra; leva o cenário para o contato |
| Explorador do ecossistema | `explorer.js` | Cada módulo mostra o que cobre e com quais camadas se conecta |
| Filtro da frota | `fleet.js` | Filtra a frota demonstrativa da Sala de Situação por status |
| Diagnóstico guiado | `diagnostic.js` | Quatro perguntas → ponto de partida sugerido entre os módulos, com os motivos; preenche o contato |

As regras do diagnóstico e as conexões entre módulos ficam em `src/content.js` (`recommend`, `MODULES.links`).

## Abertura animada (`/intro/`)

Ferramenta interna: abre com `npm run dev` e não vai para o site publicado.

Abertura de 8 s em 1920×1080 para vídeos institucionais e apresentações (`intro/index.html`, `intro/intro.js`).
Conceito "Linha de carga": a luz percorre a geometria real da logo como um caminho de carga (vigas → curvas → pilares → "U")
e, ao chegar ao apoio, uma onda de reação solidifica a marca. A logo é a original, só convertida para branco.

- Abra `http://localhost:5173/intro/` (ou via Live Server); direto pelo arquivo não funciona, porque o canvas precisa ler os pixels da logo.
- **Exportar vídeo** grava a animação em tempo real em MP4 (H.264) quando o navegador suporta, ou WebM (Chrome/Edge). Mantenha a aba visível durante a gravação.
- **Manter a logo no fim** (ou `?hold`) congela o quadro final em vez de escurecer; `?autoplay` começa sozinho.

**Na landing page**, a abertura toca como vídeo antes da entrada do hero (`assets/video/truss-abertura.webm` e `.mp4`,
controlada por `src/ui/film-intro.js`). Toca uma vez por sessão, é silenciosa (Esc encerra) e não aparece
com movimento reduzido nem quando o visitante chega por um link interno (`/#contato`). Se o vídeo falhar ou demorar mais de 3 s
para começar, o site segue normalmente. Para trocar o vídeo, substitua os dois arquivos mantendo os nomes.

## Notas

- Todos os painéis, números e status das interfaces são **demonstrativos** e estão rotulados como tal.
- O logo é exibido em versão negativa (branca) via CSS sobre o fundo escuro; o arquivo original não é modificado.
- Com `prefers-reduced-motion`, não há pins nem animações de rolagem; todo o conteúdo aparece no estado final.

## Hero cinematográfico 3D (`src/cinema/`)

Cena em tempo real com Three.js (sem vídeo, sem imagem estática animada):

| Arquivo | O que faz |
| --- | --- |
| `experience.js` | Orquestra tudo: carregamento real (%), portão "Experience with sound", laço de render, simulação (velocidade, rpm, hodômetro, combustível — **demonstrativos**), lente de raio-X, reflexos, capítulos e HUD |
| `truck.js` | Caminhão procedural em escala real: rodas giram pela distância percorrida (com desfoque de movimento rotacional no aro), suspensão mola-amortecedor na cabine e na carreta, juntas do pavimento, vibração do motor; componentes internos (motor, câmbio, cardã girando, diferenciais, freios, tanque com nível e balanço, CAN bus com pulsos, câmeras com cones de visão, carga com RFID) |
| `xray.js` | Materiais da camada técnica (layer 2): mesma geometria e mesma câmera → alinhamento exato com o caminhão |
| `environment.js` | Céu de pôr do sol, cordilheiras em camadas, terreno e estrada que correm sob o caminhão (o veículo fica centralizado), marcos, poeira, grade técnica, balizas da frota |
| `post.js` | Composição: máscara orgânica que segue o cursor (deforma com a velocidade, refração na borda), varredura técnica dos capítulos, halo de arco-íris que viaja em direção ao caminhão, reflexos dos faróis, bloom, ACES, grão e aberração cromática |
| `director.js` | Tomadas de câmera ligadas à rolagem (hero → Truss Intelligence → frota → telemetria → videotelemetria → combustível → quilometragem → manutenção) |
| `audio.js` | Trilha, motor diesel 6 cil., pneus, juntas e vento **sintetizados em tempo real** (Web Audio) — material original, sem licenças de terceiros |
| `overlay.js` | Linhas técnicas do hero, chamadas dos componentes e etiqueta da lente |

- Toque: a lente passeia sozinha; arrastar o dedo assume o controle. Resolução dinâmica protege a fluidez.
- `prefers-reduced-motion`: caminhão parado, cortes secos entre tomadas, render só sob demanda (lente continua interativa).
- Sem WebGL2: exibe `assets/hero/hero-poster.webp` (imagem de referência) e o conteúdo completo dos capítulos.
- A lente SVG antiga (`features/xray.js`) e a abertura em vídeo (`ui/film-intro.js`) não são mais chamadas na landing; os arquivos e a página `/intro/` continuam no projeto.

## Jornada "Toda a frota, em uma única tela" (`src/journey/`)

Tudo o que vem depois do hero é uma única seção (`#sistemas`, `data-jr`): um palco preso na tela, um só renderizador e seis
cenas 3D originais que se trocam por dissolução conforme a rolagem.

| Arquivo | O que faz |
| --- | --- |
| `index.js` | Linha do tempo (`END`, `PACE`), troca de cenas (`CUTS`), textos, cartões, arraste e resolução adaptativa |
| `device.js` | Cena 1, unidade de telemetria que se abre; cena 2, fibras de luz até o nó da Sala de Situação |
| `map.js` | Cena 3, mapa aéreo procedural com pulsos nas ruas e veículos |
| `workshop.js`, `wheel.js` | Cena 4, oficina digital, roda em vista explodida e ordem de serviço |
| `light.js`, `art.js` | Cena 5, campo de luz, fitas e as ilustrações 3D dos cartões |
| `studio.js` | Cena 6, estúdio claro com a tela curva e o caminhão, e o convite final |
| `post.js`, `text.js`, `util.js` | Acabamento de imagem, efeitos de texto e funções comuns |

- **Trocar um texto:** direto no `index.html`. `data-in="a,b"` e `data-out="c,d"` dizem quando ele entra e sai (em unidades da linha do tempo).
- **Trocar os cartões:** `MODULES` em `src/content.js`.
- **Deixar a rolagem mais curta ou mais longa:** `PACE` em `index.js`.
- Mapa, veículos e a OS-1042 são **demonstrativos** e estão rotulados como tal.
- Sem WebGL, o mesmo conteúdo aparece em blocos comuns (`.jr.is-static`).
- As versões anteriores desta parte estão em `export/backup-central-operacoes/` e `export/backup-vitrine-sistemas/`.

**Celular e tablet.** As regras ficam no fim de `src/styles/jornada.css` e de `src/styles/cinema.css`: em pé, tablet em pé, celular baixo (até 700 px de altura) e celular deitado (até 500 px). O palco usa a altura cheia da tela (`lvh`) e `--bar` guarda a altura da barra do navegador, para os textos de baixo ficarem sempre visíveis.
