# Connect an input and a view

The [message-list plugin](plugins.md) exposes an action and a stream. A text form, a speech recognizer, or another input can call the action. A view subscribes to the stream. Neither needs to maintain a second copy of the message list.

## Display the list

Keep `eventLog.ts` and `messageList.ts`. In your React application's `main.tsx`, start one runtime and bind its projection outside the component:

```tsx
import { makeKatakit } from '@katakit/core';
import { bind, Subscribe } from '@react-rxjs/core';
import { createRoot } from 'react-dom/client';
import { MessageListPlugin } from './messageList';

const running = makeKatakit({
  plugins: [MessageListPlugin.configure({})],
}).start();
const [useMessages, messages$] = bind(running.getObservables(MessageListPlugin).messages$);
const { addMessage } = running.getMethods(MessageListPlugin);

function MessageList() {
  const messages = useMessages();
  return (
    <>
      <button onClick={() => addMessage('Hello from the view')}>Add message</button>
      <ul>
        {messages.map((text, index) => (
          <li key={index}>{text}</li>
        ))}
      </ul>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <Subscribe source$={messages$}>
    <MessageList />
  </Subscribe>
);
```

Click **Add message** to append one item. The [React-RxJS binding](../reference/react.md#react-rxjs-bindings) keeps the list up to date and releases the view's subscription on unmount. Unmounting does not stop the runtime's effects or property subscriptions.

## Connect speech

Use [transcription utilities](../reference/transcription.md) to recognize audio. For Moonshine, `onUtteranceFinalized` receives an identified utterance; when `utterance.content.kind === 'text'`, pass `utterance.content.text` to `addMessage`. Whisper supplies finalized words instead, so explicitly choose an [assembly policy](../reference/plugins/transcript-ingestion.md#explicit-assembly) before treating them as messages. Display draft updates separately until finalization.

For conversation turns rather than individual recognition segments, adapt the recognizer callbacks to [transcript ingestion](../reference/plugins/transcript-ingestion.md). Its projections reconstruct pending and completed turns from the built-in event log.

## Choose a platform starter

The [Starters catalog](../starters/README.md) provides the permissions, model assets, input wiring, and controls for each host. Copy a starter using its README, then find these connections before replacing its behavior:

1. Where a final recognized segment enters `ingestSegment`.
2. Where a view subscribes to completed and provisional text.
3. Where Stop drains recognition and flushes the last turn.
4. Where closing the application releases capture, workers, and subscriptions.

Start with [React web](../starters/react-web.md), [Electron](../starters/electron.md), [Chrome extension](../starters/chrome-extension.md), or [Obsidian](../starters/obsidian.md). Each guide records its actual verification limits. The [MCP App](../starters/mcp-app.md) remains WIP. React Native has no dedicated starter yet.

You now have the complete path from an input method to a recorded event and an observable view. Use [Reference](../reference/README.md) when changing a plugin's configuration, storage behavior, or resource ownership.
