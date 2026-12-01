COMPOSE := docker compose

.PHONY: dev dev-detached down test lint seed build logs clean cli-build

dev:
	$(COMPOSE) up --build

dev-detached:
	$(COMPOSE) up --build -d

down:
	$(COMPOSE) down

test:
	cd api && npm test
	cd runner && npm test
	cd cli && npm test

lint:
	cd api && npm run lint
	cd runner && npm run lint

cli-build:
	cd cli && npm run build

seed:
	cd scripts && npm install && npx tsx seed.ts

build:
	$(COMPOSE) build

logs:
	$(COMPOSE) logs -f

clean:
	$(COMPOSE) down -v --remove-orphans
