# Proposta de texto — Regulamento dos Torneios: torneios promocionais

**Situação:** rascunho para aprovação do André (e, se ele quiser, do advogado). **Ainda não
publicado.** O Regulamento no ar (`backend/legal/REGULAMENTO_DOS_TORNEIOS.html`, atualização de
18/07/2026) não foi alterado.

**Por quê:** o Regulamento só descreve torneios com valor de inscrição. Os torneios promocionais
(o "Nível 0" de outubro e o torneio de boas-vindas para assinantes anuais, previsto para o fim de
novembro de 2026) funcionam de outro jeito:
- não têm inscrição;
- o prêmio é pago pela empresa;
- podem ser só para um plano de assinatura;
- a classificação completa é publicada com o nome do jogador abreviado.

Isso precisa estar escrito no documento que o jogador aceita no cadastro.

**Onde entra:** como seção 7-A, logo depois de "7. Partidas Rápidas" (não muda a numeração das
demais seções). Junto, um parágrafo na Política de Privacidade sobre a publicação da
classificação (abaixo).

Tudo o que está no texto já é como o sistema funciona hoje (conferido no código em 26/11/2026).

---

## Texto proposto — Regulamento

> **7-A. TORNEIOS PROMOCIONAIS**
>
> A plataforma poderá realizar, a seu critério, torneios promocionais sem valor de inscrição, com
> premiação custeada integralmente pela própria plataforma. Nesses torneios não há formação de
> prêmio a partir de valores dos participantes, e não se aplicam os itens 4 (Valor de Inscrição) e
> 5 (Cálculo da Premiação) deste Regulamento.
>
> **Divulgação.** Data, horário, número de vagas, mínimo de participantes, tolerância de início e
> valor do prêmio serão informados previamente no aplicativo e na página oficial da plataforma.
> Quando o prêmio variar conforme o participante ser ou não assinante, ambos os valores e a
> condição serão informados.
>
> **Quem pode participar.** Além das condições do item 2, um torneio promocional poderá ser
> exclusivo para assinantes de determinado plano. Nesse caso, só poderá ocupar uma vaga o
> participante cuja assinatura do plano exigido (ou de plano de maior duração) esteja ativa e
> liberada no momento da entrada na sala. Pedidos de assinatura ainda não confirmados não dão
> direito à vaga.
>
> **Vagas e início.** A sala do torneio abre 30 (trinta) minutos antes do horário de início. As
> vagas são preenchidas por ordem de entrada, e o participante deve manter o aplicativo aberto
> até o início. A desconexão antes do início libera a vaga, que poderá ser retomada ao reconectar,
> se ainda houver vagas. O torneio começa no horário divulgado, se atingido o mínimo de
> participantes; não sendo atingido, poderá começar após a tolerância divulgada, com os
> participantes presentes. Se o torneio não for realizado, nenhum prêmio será devido.
>
> **Formato.** Os participantes são distribuídos em mesas de até 10 (dez) jogadores. O vencedor de
> cada mesa avança para a mesa seguinte, até a mesa final, que define um único campeão. Cada
> jogador tem tempo limitado para agir; esgotado o tempo, a jogada é feita automaticamente
> ("passar" quando possível, ou "desistir"). O participante que permanecer desconectado durante o
> torneio poderá ter suas jogadas realizadas automaticamente e ser retirado da disputa.
>
> **Premiação.** Somente o campeão recebe prêmio. O prêmio é creditado na Carteira do campeão,
> aplicando-se as regras dos itens 9 (Pagamento da Premiação) e 10 (Justiça, Segurança e
> Antifraude). Quando o prêmio depender da condição de assinante, vale a assinatura ativa no
> início do torneio.
>
> **Classificação.** Todos os participantes recebem uma colocação: o campeão em primeiro lugar e
> os demais na ordem inversa da eliminação (o primeiro eliminado fica em último). A classificação
> poderá ser publicada no aplicativo e na página oficial da plataforma, com o nome de exibição
> abreviado do participante (por exemplo, "Maria S."). A colocação, exceto a de campeão, não dá
> direito a prêmio.
>
> **Interrupção.** Se o torneio for interrompido por falha técnica, a plataforma poderá
> remarcá-lo, comunicando os participantes. Não será devido prêmio por torneio não concluído.
>
> **Autoexclusão.** Participantes em período de autoexclusão não poderão participar de torneios
> promocionais.

---

## Texto proposto — Política de Privacidade

Na seção que trata do uso dos dados (perto de "nome de exibição"), acrescentar:

> Nos torneios promocionais, a classificação dos participantes poderá ser publicada no aplicativo
> e na página oficial da plataforma, exibindo apenas o nome de exibição abreviado (primeiro nome e
> inicial do sobrenome) e a colocação obtida. Nenhum outro dado pessoal é divulgado.

---

## Depois de aprovado

1. Aplicar os dois textos em `backend/legal/REGULAMENTO_DOS_TORNEIOS.html` e
   `backend/legal/POLITICA_DE_PRIVACIDADE.html`, mudar a data de "Última atualização" e espelhar
   em `docs/legal/final/` e nos `.md`/`.docx`.
2. Decidir com o André se aumenta a versão dos termos (`LEGAL_VERSION`). Isso registra quem
   aceitou o texto novo; a seção 12.3 já diz que continuar usando = concordar.
3. Fazer deploy na Railway, fora do dia de um torneio.
