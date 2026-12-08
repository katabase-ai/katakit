import type { ComponentProps } from 'react';
import { NotesConnection } from './NotesConnection';
import { NotesView } from './NotesView';

type NotesDemoProps = Pick<
  ComponentProps<typeof NotesConnection>,
  'runtime' | 'connect' | 'listening'
> &
  Pick<
    ComponentProps<typeof NotesView>,
    'controls' | 'connectionHelp' | 'renderModelControls' | 'showIntroduction'
  >;

/** Compose visit-owned admission with a document that stays mounted across capture changes. */
export const NotesDemo = ({ runtime, connect, listening, ...view }: NotesDemoProps) => (
  <NotesConnection runtime={runtime} connect={connect} listening={listening}>
    {feedback => <NotesView {...view} {...feedback} runtime={runtime} configured={!!connect} />}
  </NotesConnection>
);
