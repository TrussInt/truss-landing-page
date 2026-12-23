# Publicação da landing

## Situação em 23/12/2026

Tudo abaixo foi medido **numa máquina local com Docker**. Nada rodou ainda no ambiente de teste nem em produção.

| Conferência | Como repetir |
| --- | --- |
| Imagem monta, `nginx -t` passa, processo sem root, só os arquivos da página na imagem | `bash ferramentas/gate.sh` |
| Cabeçalhos de segurança, código-fonte fora do ar, erro sem nome de servidor, validação e limite do formulário | `bash ferramentas/gate.sh` |
| 100 visitas ao mesmo tempo, sem erro | `bash ferramentas/gate.sh` |
| Nenhum segredo no histórico, nenhuma falha alta ou crítica nas dependências nem, com correção disponível, na imagem | `bash ferramentas/varredura.sh` |
| 100 visitantes por 15 min com o processador preso em 10m | `bash ferramentas/carga.sh` |

O portão testa o commit, não a pasta de trabalho. Os três comandos, e o pico de 500 visitantes com 50m, rodam também no GitHub (`gate-prod`) a cada proposta de entrada na `main`.

## Recursos pedidos e por quê

Cada visitante baixa a página inteira, lê de 15 a 45 s e volta; 1 em 50 manda o formulário. Critérios: arquivo em até 500 ms,
página e formulário em até 3 s (95% dos casos), menos de 1% de falha. Memória limitada a 128 MiB, sem swap.

Medido no commit `ced7f66`, cada teste numa máquina do GitHub só para ele:

| Processador | Teste | Arquivo p95 | Página p95 | Formulário p95 | Falhas | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| **preso em 10m** | 100 visitantes por 15 min | 76 ms | 88 ms | 491 ms | 0 em 10.146 pedidos | **passou** |
| preso em 50m | salto de 10 para 500 visitantes, 2 min, rodada 1 | 0,7 ms | 1 ms | 1,6 ms | 0 em 7.613 pedidos | passou |
| preso em 50m | o mesmo, rodada 2 | 0,8 ms | 2 ms | 1,8 ms | 0 em 7.657 pedidos | passou |
| preso em 50m | o mesmo, rodada 3 | 0,9 ms | 2 ms | 2,1 ms | 0 em 7.635 pedidos | passou |

**O pico reprovou em 4 de 8 rodadas nas versões anteriores** (de `f2cab8a` a `2d6eefc`), sempre pelo tempo do arquivo, de 502 ms a 2,11 s, e sem
pedido falho. O salto gastava quase os 50m inteiros, e o resultado dependia da máquina sorteada. Por isso o pico roda três vezes, e a página
foi encolhida até sobrar folga: o CSS, o logo e os contatos vão dentro dela, e o nginx usa um processo só. **Cada pedido a mais por visita
gasta essa folga:** antes de separar um arquivo novo, repita o pico.

O manifesto pede 10m e não põe teto de processador: o teste prende em 10m para medir o pior caso, o nó disputado.
O consumo médio foi de 2m com 100 visitantes. O pico de 500 não foi medido com 10m. Presa em 10m, a partida levou até 50 s, e a sonda espera até 2 min.
Memória, na amostra mais alta: 85 MiB com 100 visitantes e 87 MiB no pico, com parte do cache de arquivos na conta. O limite é 128 MiB e
não houve morte por falta de memória. Meça com a máquina livre: disputada, a mesma imagem reprova com 10m.
A primeira visita baixa cerca de 320 KB em três pedidos, fora as fontes externas. Com muitos visitantes, a banda acaba antes do servidor:
100 visitas no mesmo segundo são perto de 260 Mbit/s.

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
