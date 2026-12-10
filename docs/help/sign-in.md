# Sign in

## What it does

Signs a person in with a one-time code, sent by text to the phone on their account or by email, as they choose. The code comes with a link that signs in with one tap instead. Only people the business has invited can sign in; there are no passwords.

## Who may

Anyone the business has invited (anyone with an account at the business whose address the page is on). Nobody else gets a code, and the page answers the same for any email, so it tells no one who is invited.

## Rules

- **Two ways to get the code:** **Text me a code** (the first, and what Enter does) and **Email me a code**.
- **A text goes to the phone on the person's account at this business**, from the business's own texting number. That phone is the one the office saved for them, or the one they gave under Preferences, Text messages, whichever came last. With no phone on the account, or a text that cannot go (the business has no texting number yet, the number replied STOP, the text service is down), the code comes by email instead. A code always arrives one way or the other.
- **No text opt-in is needed for a code.** The person asked for this one text, so it needs no yes to texts; it says nothing else and carries no offers. Texts about orders still need the person's yes in Preferences. A number that replied STOP gets no texts at all, codes included, and is emailed.
- **The code works once and ends after one hour.** One code a minute can be sent to an address; **Send again** and **Email it instead** wait for that minute.
- **The text is short:** "Use verification code 123456 for LAMO Distributor Corp" (the business's name as set in Settings), then the link. Its last line ties the code to the app's address, so iPhones and Android phones offer it above the keyboard on this site, and nowhere else.
- **The link signs in with a tap, once.** It opens a page of the app at the business's address that asks for one tap on **Sign in**: email scanners and phone link previews open links by themselves and must not use it up. It works once, ends with the code (one hour), and a used or old link says so, with **Get a new code**. It signs in the browser it opens in: on an iPhone that is Safari, not the app saved to the home screen, so someone who uses the saved app types the code there instead.
- **An empty or incomplete email, or an empty code,** is said under the field in the page's language, and nothing is sent.
- **Nothing is logged** with the code, the link, the email or the phone. The link keeps its token after `#`, which browsers never send to a server.

## What follows

The person is signed in on this device and lands where they were going (or the start page). Nobody else is told.

## Steps on screen

**English**

1. Type your **Email**.
2. Press **Text me a code** (or Enter), or **Email me a code**.
3. The screen says where the code is coming: "If you@example.com is invited, a code is on its way by text, or by email if the account has no phone."
4. Type the **Code** (your phone may offer it above the keyboard) and press **Sign in**.
5. No code? After a minute, press **Send again**, or **Email it instead**. **Another email** goes back to the first step.

Or tap the link in the text or the email, then press **Sign in** on the page it opens. If it says the link expired or was already used, press **Get a new code**.

**Español**

1. Escriba su **Correo**.
2. Toque **Enviarme un código por SMS** (o Enter), o **Enviarme un código por correo**.
3. La pantalla dice cómo llega: "Si usted@ejemplo.com está invitado, le llegará un código por SMS, o por correo si la cuenta no tiene teléfono."
4. Escriba el **Código** (su teléfono puede ofrecerlo sobre el teclado) y toque **Entrar**.
5. ¿No llegó? Después de un minuto, toque **Reenviar** o **Mejor por correo**. **Otro correo** vuelve al primer paso.

O toque el enlace del SMS o del correo y luego **Entrar** en la página que abre. Si dice que el enlace venció o ya se usó, toque **Pedir otro código**.

## Tool for agents

None. Signing in is done by the person on this page. An outside AI app signs in to the MCP server with its own person's account, and every tool then acts as that person.

Behind the page: `chooseSignInWay` (function `sign-in`, public) keeps the choice of text for a few minutes, for the business whose address the page is on; Supabase Auth makes, limits and checks the code; the Send Email hook (function `send-email`) delivers it through `deliverSignInCode`, with the link from `core/signInLink.ts`; the page `/in` signs in with `verifyOtp` and the link's token.
