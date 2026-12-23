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

Medido no commit `f2cab8a`, numa máquina do GitHub só para o teste:

| Processador | Teste | Arquivo p95 | Página p95 | Formulário p95 | Falhas | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| **preso em 10m** | 100 visitantes por 15 min | 201 ms | 307 ms | 799 ms | 0 em 20.158 pedidos | **passou** |
| preso em 50m | salto de 10 para 500 visitantes, 2 min | 1 ms | 3 ms | 35 ms | 0 em 14.639 pedidos | passou |

O manifesto pede 10m e não põe teto de processador: o teste prende em 10m para medir o pior caso, o nó disputado.
O consumo médio foi de 4m com 100 visitantes. O pico de 500 não foi medido com 10m. Presa em 10m, a partida levou 50 s, e a sonda espera até 2 min.
Memória, na amostra mais alta: 85 MiB com 100 visitantes e 91 MiB no pico, com parte do cache de arquivos na conta. O limite é 128 MiB e
não houve morte por falta de memória. Meça com a máquina livre: disputada, a mesma imagem reprova com 10m.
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
