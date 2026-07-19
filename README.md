<p align="center">
  <img src="public/assets/threadwing-icon.png" alt="ThreadWing icon" width="112" />
</p>

<h1 align="center">ThreadWing</h1>

<p align="center">A phone-first control deck for your local coding-agent tasks.</p>

ThreadWing turns a spare phone into a landscape remote for the Codex App Server running on your Mac. It shows real local tasks, streams agent output, sends text or voice instructions, handles approvals, and alerts you when another task finishes.

The interface is English by default and can switch to Chinese at any time.

## Highlights

- Reads the same recent interactive tasks exposed by the local App Server.
- Polls shared task state and shows a live, tappable completion alert.
- Streams responses and tool activity over WebSocket.
- Supports new task, task switching, text input, review, retry, stop, and four reasoning-effort levels.
- Sends input to an active turn with `turn/steer` instead of starting a conflicting turn.
- Relays command, file-change, permission, and user-input requests to the phone.
- Includes generated mechanical key sounds and haptic feedback.
- Works as an installable landscape PWA and is ready to wrap in an Android or HarmonyOS shell.

## Requirements

- macOS with Codex Desktop or the Codex CLI installed and signed in
- Node.js 20 or newer
- A phone on the same trusted Wi-Fi or Tailscale network

ThreadWing prefers the runtime bundled with Codex Desktop and falls back to `codex` on `PATH`. Set `CODEX_BINARY` to use a specific executable.

## Quick start

```bash
git clone https://github.com/LongQIByte/ThreadWing.git
cd ThreadWing
npm install
npm start
```

Open `http://127.0.0.1:4500` on the Mac. The settings panel and terminal output list the addresses available to your phone, usually one of:

```text
http://100.x.x.x:4500       # Tailscale
http://192.168.x.x:4500     # local Wi-Fi
```

The default task working directory is the ThreadWing project directory. Override it when starting the server:

```bash
THREADWING_CWD=/absolute/path/to/your/project npm start
```

Other options:

| Variable | Default | Purpose |
| --- | --- | --- |
| `THREADWING_CWD` | ThreadWing directory | Working directory for new tasks and reviews |
| `THREADWING_HOST` | `0.0.0.0` | Web server bind address |
| `THREADWING_PORT` | `4500` | Web server port |
| `CODEX_BINARY` | Auto-detected | Codex executable path |

## How it works

```text
Phone browser / PWA
        ↕ WebSocket over LAN or Tailscale
ThreadWing middleware on the Mac
        ↕ JSONL over stdio
Codex App Server
```

ThreadWing uses `thread/list` and `thread/read` for local task history, plus the turn and item notifications emitted by the App Server. A lightweight 2.5-second monitor also checks the shared task database, allowing the phone to notice work completed in another Codex client process. Clicking the completion card selects that task and loads its latest history.

The Codex App Server is currently described by OpenAI as a development/debugging interface and may change. ThreadWing opts into its experimental API surface for the controls used here.

## Voice input

The web version uses `SpeechRecognition` or `webkitSpeechRecognition` when the browser provides it. Browser support and microphone rules vary; some browsers require HTTPS for microphone access. If voice recognition is unavailable, ThreadWing opens text input instead.

For an Android or HarmonyOS package, keep the existing WebSocket protocol and replace only the browser speech layer with the platform speech recognizer for the most reliable experience.

## Security

ThreadWing is a powerful local controller and does not currently include user authentication. By default it listens on all local interfaces so a phone can connect.

- Use it only on a trusted LAN or a private Tailscale network.
- Do not forward port 4500 to the public internet.
- Use the host firewall or set `THREADWING_HOST=127.0.0.1` when phone access is not needed.
- Remember that connected devices can see task summaries and responses and can send agent actions.

Codex credentials remain on the Mac; ThreadWing never sends them to the phone.

## Development

```bash
npm run check          # syntax checks
npm run test:unit      # task-monitor tests
npm run test:protocol  # live ephemeral App Server round trip
npm run test:completion # cross-process alert test; requires a running server
npm test               # syntax, unit, and protocol checks
```

## 中文说明

ThreadWing 可以把闲置手机变成 Mac 上本地编程智能体的横屏控制台。它直接读取 App Server 提供的真实任务，可切换任务、发送文字或语音、停止与重试、处理审批，并实时提示其他客户端中刚完成的任务。启动后点击右上角的“中文”即可切换界面语言。

手机与 Mac 请连接同一个可信 Wi-Fi，或使用 Tailscale 虚拟局域网。不要把 4500 端口暴露到公网。若要控制其他项目，请使用：

```bash
THREADWING_CWD=/你的项目绝对路径 npm start
```

## License and independence

Released under the [MIT License](LICENSE).

ThreadWing is an independent open-source project. It is not affiliated with, endorsed by, or sponsored by OpenAI. “Codex” and “OpenAI” are used only to describe technical compatibility. The ThreadWing name and wing icon are original project branding and do not use OpenAI product logos.
