# RH Ponto Executivo

Aplicacao web em React + TypeScript para importar folhas de ponto em PDF, consolidar indicadores de RH e exportar relatorios em PDF e Excel.

## Como executar

```bash
pnpm install
pnpm dev
```

Acesse `http://127.0.0.1:5173`.

## Funcionalidades

- Upload de multiplos PDFs.
- Leitura automatica de colaborador, matricula, cargo, periodo, horas trabalhadas, horas extras, banco de horas, atrasos e faltas.
- Dashboard com indicadores, ranking, graficos por colaborador, setor e evolucao mensal.
- Tabela com filtros por nome, periodo, setor, status e minimo de horas extras.
- Edicao local de motivo da hora extra e observacoes.
- Modal individual com historico e geracao de PDF individual.
- Exportacao de PDF RH consolidado e planilha Excel.
- Persistencia em `localStorage` e merge por matricula + periodo para evitar duplicidade.
- Banco de horas calculado como `Horas extras - (-) Horas faltas`.

## Amostra validada

O parser foi calibrado com o PDF `07472e6f-0f8b-415d-80cc-ad8c403dff44.pdf`, contendo 31 paginas/colaboradores do periodo `26/05/2026 a 25/06/2026`.
