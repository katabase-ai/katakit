import type { ComponentProps } from 'react';
import { NotesConnectionOwner } from './NotesConnectionOwner';
import { NotesView } from './NotesView';

type NotesDemoProps = Pick<
  ComponentProps<typeof NotesConnectionOwner>,
  'runtime' | 'connect' | 'listening'
> &
  Pick<
    ComponentProps<typeof NotesView>,
    'controls' | 'connectionHelp' | 'renderModelControls' | 'showIntroduction'
  >;

/** Compose visit-owned admission with a document that stays mounted across capture changes. */
export const NotesDemo = ({ runtime, connect, listening, ...view }: NotesDemoProps) => (
  <NotesConnectionOwner runtime={runtime} connect={connect} listening={listening}>
    {feedback => <NotesView {...view} {...feedback} runtime={runtime} configured={!!connect} />}
  </NotesConnectionOwner>
);
