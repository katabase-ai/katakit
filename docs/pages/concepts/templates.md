---
documentationMaturity:
  level: reviewed
---

# Connect an input and a view

The [message-list plugin](plugins.md) exposes an action and a stream. A text form, a speech recognizer, or another input can call the action. A view subscribes to the stream. Neither needs to maintain a second copy of the message list.

## Display the list

Keep `eventLog.ts` and `messageList.ts`. In your React application's `main.tsx`, start one runtime and read its message-list projection in the component:

```tsx
import { makeKatakit } from '@katakit/core';
import { useObservableLatest } from '@katakit/react';
import { createRoot } from 'react-dom/client';
import { MessageListPlugin } from './messageList';

const running = makeKatakit({
  plugins: [MessageListPlugin.configure({})],
}).start();
const { messages$ } = running.getObservables(MessageListPlugin);
const { addMessage } = running.getMethods(MessageListPlugin);

function MessageList() {
  const messages = useObservableLatest(messages$);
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

createRoot(document.getElementById('root')!).render(<MessageList />);
```

Click **Add message** to append one item. Each emission already contains the full list, so [`useObservableLatest`](../reference/react/use-observable-latest.md) renders the current list and releases the view's subscription on unmount. Because `main.tsx` starts Katakit outside React, the application calls `running.stop()` when its session ends.

## Connect speech

Use [transcription utilities](../reference/transcription.md) to recognize audio. Their `onFinal` callback receives a finalized text segment; it can call the same `addMessage(segment.text)` method. Provisional text changes while recognition runs, so display it separately until it becomes final.

For conversation turns rather than individual recognition segments, adapt the recognizer callbacks to [transcript ingestion](../reference/plugins/transcript-ingestion.md). Its projections reconstruct pending and completed turns from the built-in event log.

## Choose a platform starter

The [Starters catalog](../starters/README.md) provides the permissions, model assets, input wiring, and controls for each platform. Copy a starter using its README, then find these connections before replacing its behavior:

1. Where a final recognized segment enters `ingestSegment`.
2. Where a view subscribes to completed and provisional text.
3. Where Stop drains recognition while the session stays open for more input.
4. Where the integration layer releases capture, workers, and view subscriptions and stops the running Katakit instance.

Start with [React web](../starters/react-web.md), [Electron](../starters/electron.md), [Chrome extension](../starters/chrome-extension.md), or [Obsidian](../starters/obsidian.md). Each guide describes the platform checks. The [MCP App](../starters/mcp-app.md) is experimental.

You now have the complete path from an input method to a recorded event and an observable view. Use [Reference](../reference/README.md) when changing a plugin's configuration, storage behavior, or resource ownership.
