# APEX Control Center

Interface web do portal administrativo de licenças APEX BOT. O serviço de licenciamento, os dados e o código do bot não fazem parte deste repositório.

## Desenvolvimento

Node.js 22. Execute `npm ci`, `npm run test:unit`, `npx playwright install --with-deps chromium`, `npm run test:ui` e `npm run build`. Os arquivos estáticos ficam em `dist/`.

## Validação e hospedagem

O GitHub Actions executa os testes e disponibiliza o build como artefato, sem publicar automaticamente no GitHub Pages. Para hospedagem comercial, o repositório contém configuração opcional para Netlify (`netlify.toml`): compilação com testes de unidade, diretório `dist` e cabeçalhos de segurança. A implantação depende da validação do fluxo completo e da configuração do domínio autorizado no servidor administrativo.

O portal exige conta autorizada e autenticação em dois fatores. A chave pública de API não concede acesso administrativo. Nenhuma credencial privada deve ser adicionada ao frontend.
