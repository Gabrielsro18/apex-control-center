# APEX Control Center

Interface web do portal administrativo de licenças APEX BOT. O serviço de licenciamento, os dados e o código do bot não fazem parte deste repositório.

## Desenvolvimento

Node.js 22. Execute `npm ci`, `npm run test:unit`, `npx playwright install --with-deps chromium`, `npm run test:ui` e `npm run build`. Os arquivos estáticos ficam em `dist/`.

O portal exige conta autorizada e autenticação em dois fatores. A chave pública de API não concede acesso administrativo. Nenhuma credencial privada deve ser adicionada ao frontend.
