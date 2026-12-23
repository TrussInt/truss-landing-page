# Publicação da landing

## Situação em 23/12/2026

Tudo abaixo foi medido **numa máquina local com Docker**. Nada rodou ainda no ambiente de teste nem em produção.

| Conferência | Como repetir |
| --- | --- |
| Imagem monta, `nginx -t` passa, processo sem root, só os arquivos da página na imagem | `bash ferramentas/gate.sh` |
| Cabeçalhos de segurança, código-fonte fora do ar, erro sem nome de servidor, validação e limite do formulário | `bash ferramentas/gate.sh` |
| 100 visitas ao mesmo tempo, sem erro | `bash ferramentas/gate.sh` |
| Nenhum segredo no histórico, nenhuma falha alta ou crítica nas dependências nem, com correção disponível, na imagem | `bash ferramentas/varredura.sh` |
| 100 visitantes por 5 min com o processador preso em 0,1 | `bash ferramentas/carga.sh` |

O portão testa o commit, não a pasta de trabalho. Os três comandos rodam também no GitHub (`gate-prod`) a cada proposta de entrada na `main`.

## Recursos pedidos e por quê

Cada visitante baixa a página inteira, lê de 15 a 45 s e volta; 1 em 50 manda o formulário. Critérios: arquivo em até 500 ms,
página e formulário em até 3 s (95% dos casos), menos de 1% de falha. Memória limitada a 128 MiB, sem swap.

| Processador | Duração | Arquivo p95 | Página p95 | Formulário p95 | Falhas | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| preso em 10m | 5 min | 27,6 s | 30,3 s | 38,3 s | 0 | reprovou |
| preso em 20m | 90 s | 3,9 s | 4,8 s | 17,5 s | 0 | reprovou |
| preso em 30m | 90 s | 1,1 s | 1,2 s | 5,6 s | 0 | reprovou |
| preso em 50m | 5 min | 543 ms | 697 ms | 3,6 s | 0 | reprovou |
| **preso em 100m** | 5 min | 1 ms | 5 ms | 32 ms | 0 em 5.971 pedidos | **passou** |
| solto, pico de 500 visitantes | 2 min | 1 ms | 3 ms | 6 ms | 0 em 12.327 pedidos | passou |

O consumo médio é baixo (5 a 10m); o que pede 100m são as rajadas. O manifesto pede 100m e não põe teto de processador.
Memória em uso: 41 MiB com 100 visitantes e 50 MiB no pico; por isso o pedido é 48 MiB e o limite, 128 MiB. Nenhuma morte por falta de memória.
A primeira visita baixa cerca de 360 KB, fora as fontes externas. Com muitos visitantes, a banda acaba antes do servidor:
100 visitas no mesmo segundo são perto de 290 Mbit/s.

## O que o ambiente tem de garantir

- **TLS 1.2 ou mais novo**, com redirecionamento de HTTP para HTTPS.
- **Um proxy da Cloudflare na frente.** O limite por visitante do formulário usa o `CF-Connecting-IP`, que a borda grava. Sem ela,
  o visitante consegue inventar esse cabeçalho e só sobra o teto de 30 envios por dia.
- **A rota usa o Middleware `limite-por-visitante`** de `deploy/landing.yaml`, com a origem lida do mesmo cabeçalho.
- **A imagem entra por `sha-<commit>` e digest**, montada com `--build-arg REVISAO=<commit>`.
- **O segredo `truss-landing-contato`** vem do cofre, com as variáveis do `.env.example` e a chave de uma conta de e-mail só desta página.
- **SPF, DKIM e DMARC** no domínio que envia e **CAA** no domínio da página.
- Repetir a carga e as conferências de segurança no endereço de teste antes de produção.

## Limites conhecidos

- A CSP aceita script embutido (`'unsafe-inline'`), porque a página tem dois no HTML.
- As fontes vêm do Google Fonts e da Fontshare.
- Sem JavaScript, a página mostra só a abertura e um aviso.
