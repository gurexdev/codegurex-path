# CodeGurex Path

**Aprende cómo funcionan los sistemas. Después, aprende a protegerlos.**
*Learn how systems work. Then learn how to secure them.* · [English](#english)

```sh
npx codegurex-path
```

![CodeGurex Path a pantalla completa](https://raw.githubusercontent.com/gurexdev/codegurex-path/main/docs/demo.gif)

Una ruta de ciberseguridad que se abre a pantalla completa en tu terminal. Gratis, en
español e inglés, sin cuenta, sin rastreo y sin conexión después de instalarla.

| | |
| --- | --- |
| **88 lecciones** en 13 etapas | De «qué es una computadora» a seguridad de agentes de IA y criptografía poscuántica |
| **8 laboratorios** | Misiones en una terminal simulada: nada toca tus archivos |
| **4 simuladores** | Subredes, efecto avalancha del hash, TLS 1.3 poscuántico y ataque a un agente de IA |
| **Repaso inteligente** | Te vuelve a preguntar justo antes de que se te olvide |

![Mapa de la ruta](https://raw.githubusercontent.com/gurexdev/codegurex-path/main/docs/map.png)
![Laboratorio con terminal simulada](https://raw.githubusercontent.com/gurexdev/codegurex-path/main/docs/lab.png)
![Simulador de ataque a un agente de IA](https://raw.githubusercontent.com/gurexdev/codegurex-path/main/docs/agent.png)

## Requisitos

- Node.js **22.13 o posterior de la rama 22, o 24 en adelante**.
- Para la pantalla completa: una terminal con 256 colores y al menos 60x20. Windows
  Terminal, PowerShell o CMD en Windows 11, macOS y Linux. Mejor desde 100x30.
- En terminales más limitadas se abre una versión clásica con menús numerados.

## Comandos

| Comando | Qué abre |
| --- | --- |
| `codegurex-path` | La pantalla principal |
| `codegurex-path roadmap` | El mapa de las 13 etapas |
| `codegurex-path learn ai-security` | Una etapa |
| `codegurex-path lesson future passkeys` | Una lección |
| `codegurex-path quiz networking` | El examen de una etapa |
| `codegurex-path labs [id]` | Los laboratorios, o una misión |
| `codegurex-path tools [subnet\|avalanche\|tls\|agent]` | Los simuladores |
| `codegurex-path review` | El repaso de hoy |
| `codegurex-path search cuántica` | Busca lecciones en los dos idiomas |
| `codegurex-path practice linux` | Imprime los ejercicios de una etapa |
| `codegurex-path progress [--json]` | Tu progreso |
| `codegurex-path settings` | Idioma, animaciones, color y caracteres |
| `codegurex-path reset` | Archiva tu progreso y empieza de cero |

Opciones: `--lang es|en`, `--plain` (texto simple, útil con lectores de pantalla) y
`--no-color`. También se respetan `NO_COLOR` y `CODEGUREX_ASCII=1`. Con la salida
redirigida se imprime texto simple y nunca se espera una respuesta.

## La ruta

| | Etapa | Lecciones | | Etapa | Lecciones |
| --- | --- | ---: | --- | --- | ---: |
| 1 | Fundamentos | 6 | 8 | Seguridad de API | 4 |
| 2 | Redes | 14 | 9 | Infraestructura | 4 |
| 3 | Linux | 11 | 10 | Nube | 4 |
| 4 | Programación | 9 | 11 | DevSecOps | 5 |
| 5 | Software y web | 5 | 12 | Seguridad de IA | 8 |
| 6 | Seguridad básica | 5 | 13 | El futuro | 8 |
| 7 | Seguridad web | 5 | | | |

Cada lección trae la idea, por qué importa, un ejemplo, una práctica segura y un reto.
Todas las etapas están abiertas desde el principio. Un reto acertado da 10 XP y un
laboratorio 25 XP, una sola vez.

## Tus datos

El progreso se guarda solo en tu computadora, en `%APPDATA%\codegurex-path\` (Windows) o
`~/.config/codegurex-path/` (macOS y Linux). `CODEGUREX_PATH_HOME` cambia la carpeta y
debe ser una ruta absoluta. Si vienes de la versión 0.1, tu progreso se conserva y queda
una copia del archivo anterior en `state-v1.json`.

`reset` guarda una copia `state-backup-*.json` antes de empezar de cero. Si una sesión se
cerró mientras guardaba y aparece un aviso de bloqueo, cierra todas las sesiones y borra
solo `state.lock`.

## Límites

- Es una base para aprender, no una certificación ni un curso completo.
- Los exámenes reutilizan las preguntas de las lecciones.
- La terminal de los laboratorios es una simulación con un grupo pequeño de comandos.
- Los simuladores explican la idea; no son herramientas de auditoría.

Practica solo en equipos tuyos o con autorización. La aplicación no ejecuta los ejercicios,
no escanea redes, no pide credenciales y no hace conexiones a Internet.

## Licencia

© 2026 CodeGurex. **Todos los derechos reservados.** Puedes instalarla y usarla gratis para
aprender o enseñar. No puedes modificarla, copiarla, redistribuirla ni venderla sin permiso
escrito. Lee la [licencia completa](LICENSE).

---

## English

A free, full-screen cybersecurity learning path for your terminal, in Spanish and English.
No account, no tracking, and offline once installed. The language follows your system; use
`--lang en` or press `L` on the home screen to change it.

- **88 lessons in 13 stages**, from how computers work to AI agent security and
  post-quantum cryptography.
- **8 labs** in a simulated terminal that never touches your files.
- **4 simulators**: subnets, hash avalanche, post-quantum TLS 1.3 and an AI agent attack.
- **Spaced repetition** that asks again right before you forget.

Full screen needs 256 colors and at least 60x20. Smaller or limited terminals, and
`--plain`, get a classic numbered interface. The commands are listed [above](#comandos), and
`codegurex-path --help` describes each one in English. Progress stays on your computer;
progress from 0.1 is kept. Only practice on systems you own or are authorized to test.

### License

© 2026 CodeGurex. **All rights reserved.** You may install and use it free of charge to learn
or teach. You may not modify, copy, redistribute or sell it without written permission. Read
the [full license](LICENSE).

## Development

Notes for the author. External contributions are not accepted.

```sh
npm ci
npm run check                 # build and tests
npm run dev -- roadmap
```

```text
src/
  tui/        full-screen engine (screen, globe, widgets) and its views
  labs/       simulated shell and missions
  content/    lessons in both languages, one file per stage
  core/       curriculum, progress, spaced repetition, validation and storage
  commands/   classic interface for limited terminals and redirected output
  i18n/       interface text
```

Strict TypeScript with three runtime dependencies: Commander, Inquirer and Chalk. The
full-screen engine is our own. The globe uses land outlines from
[Natural Earth](https://www.naturalearthdata.com/) (public domain).

See also [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).
