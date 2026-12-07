# Casa Livro

Finanças pessoais e domésticas em partidas dobradas.

## Installation

```bash
# Clone o repositório
git clone https://github.com/wagnermarques/casa-livro.git
cd casa-livro

# Instale as dependências
npm install

# Configure o Supabase
cp .env.example .env
# Edite .env com suas credenciais do Supabase

# Inicie o servidor de desenvolvimento
npm run dev
```

## Build para produção

```bash
npm run build
```

## Estrutura do projeto

- `src/`: Código-fonte da aplicação
  - `domain/`: Regras de contabilidade em partidas dobradas
  - `services/`: Integração com Supabase
  - `views/`: Componentes da interface
  - `styles/`: Estilos globais
- `supabase/`: Migrations e seed do banco de dados
- `tests/`: Testes automatizados

## Licença

GPL-3.0-or-later