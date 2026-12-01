# Conversations and transcripts

A **conversation** consists of participants' spoken contributions over time. A **transcript**
represents that speech as text. It can also describe who spoke, when they spoke, and where
their contributions began and ended, when that information is known.

Katakit distinguishes words, utterances, and turns to describe speech at different levels.
These concepts also apply to a recording of one person speaking.

## Speakers and attribution

A **speaker** is a participant whose speech appears in the conversation. **Speaker attribution**
associates a piece of the transcript with a speaker. A label such as “Speaker 1” can distinguish
a voice without identifying the person's name.

A microphone or recording supplies audio; it is an
[audio source](speech-recognition.md#sources), not a speaker. One source can
contain several voices, so its label does not establish speaker identity. Speech can belong to
a speaker even when that speaker's identity or label is unknown.

## Words

A **word** is a linguistic unit represented in the transcript. Written words are not always
separated by spaces; identifying individual words depends on the language.

Recognizing text and locating each word in the audio are different capabilities. A transcript
may contain readable words without **word timestamps**, which indicate when each word was
spoken, or speaker labels.

## Utterances

An **utterance** is a stretch of speech by one speaker. A **speech-segmentation rule** decides
where that stretch begins and ends. An utterance may be a fragment, a sentence, or several
sentences.

For example, a segmentation rule can use a pause to mark the end of an utterance. The rule
must be identified: different pause thresholds can divide the same speech differently.
Punctuation alone does not establish an utterance boundary.

## Turns

A **turn** is one speaker's contribution to a conversation. It may contain several utterances,
including pauses, before that speaker yields or is considered finished under an explicit
conversational policy.

A **conversational policy** specifies how to decide that a speaker's contribution has ended.
For example, it might use a pause of a specified duration, evidence from the meaning of the
speech, or an explicit signal from the speaker. The policy must be identified because a pause
can also occur while a speaker is still developing their contribution.

Consider this exchange:

- Alice: “I think…”
- Alice pauses, then continues: “…we should leave tomorrow.”
- Bob: “Agreed.”

A speech-segmentation rule might identify Alice's speech as two utterances within one turn.
Her pause can end an utterance without ending her contribution. A conversational policy needs
additional evidence or an explicit decision to consider her turn finished; an utterance ending
does not imply that decision.

## Overlap

People can interrupt or speak simultaneously. Their utterances and turns can overlap in audio
time; they need not form a sequence of non-overlapping intervals. For example, Bob might begin
“Agreed” before Alice finishes “tomorrow.” That overlap does not make their speech one turn.

## Partial knowledge

An application may have text without word timestamps, utterance boundaries, turn boundaries,
or speaker attribution. These concepts do not require every transcript to contain all that
information. Missing information should remain unknown rather than being invented from
punctuation, input devices, or the order in which text reaches the application.

[Speech recognition](speech-recognition.md) explains how software turns audio into text and why
completing a piece of transcription does not mean the speaker has finished talking. The
[transcript-ingestion reference](../reference/plugins/transcript-ingestion.md) describes how the
current plugin records supplied text and groups it.
