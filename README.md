# Familia Castro Trips

Caderno de despesas de viagens. Corre no **GitHub Pages**. Não usa Vercel.

Em cada despesa podes juntar fotos ou PDFs (reservas, bilhetes). O separador **Programa** mostra o guião dia a dia. As contas dividem-se entre Carlos e João. No **Resumo**, o símbolo da moeda fica em cima e os valores seguem a moeda escolhida. Uma lista escolhe Carlos ou João e mostra as despesas dessa pessoa por categoria, com emoji, título, data e valor, e envio por WhatsApp. O quadro **Por Categoria** mostra o total e as despesas de cada categoria. O quadro **Quem paga** soma todas as despesas lançadas.

Os dados ficam no telemóvel; o **Supabase** é opcional e configura-se em **Câmbios** (URL, chave Publishable e row id). Nada disso vem embutido na app.

## Link no telemóvel

Depois do repositório no GitHub e do Pages ligado, o endereço é:

`https://<a-tua-conta>.github.io/<nome-do-repo>/`

No iPhone: Safari → Partilhar → **Adicionar ao ecrã de início**.  
No Android: Chrome → menu → **Instalar aplicação**.

## Publicar no GitHub

1. No repositório: **Settings → Pages → Source → GitHub Actions**.
2. (Opcional) Em **Settings → Secrets and variables → Actions** cria:

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SUPABASE_ROW_ID`

3. Faz push para `main`. O workflow **GitHub Pages** publica o site.

Sem secrets, a app abre na mesma; a nuvem liga-se depois em **Câmbios → Supabase**.

## Local

```bash
npm install
npm run dev -- --port 43147
```

O `npm run build` gera a pasta `out/` (site estático, o mesmo que o Pages serve).
