# Votel as a service behind an app

How an app on this stack (Vue static build, Supabase backend) uses Votel without Votel becoming its database or backend. Each use sits behind one interface in the app, so it can move to another provider by changing one adapter. Written in general terms; product specifics stay in `docs/build-spec.md`.

| Use | How the app reaches Votel | Who pays | Status |
|---|---|---|---|
| Hosting the built web app | The build (`dist`) is uploaded to the Website's storage zone with its storage password (kept in the macOS Keychain, read by `scripts/upload-dist.sh`); the CDN cache is purged with the MCP `purge_cache` tool | The account that owns the Website | Verified 2026-11-30 |
| Sending email (sign-in codes, notices) | A Supabase Edge Function calls Votel's email API with the sub-account's secret key (`sk_...`, `X-API-Key`), kept in Supabase secrets | The sending account | Verified 2026-11-25 (see `workflows-crm.md`) |
| Sending email through a workflow | The app's server POSTs the whole email (address, subject, HTML, attachment link) to a webhook-triggered workflow with one email step | The account the workflow runs in | Proof passed 2026-12-03, see `workflows-crm.md` |
| Generating images (product photos) | The app's server POSTs to a workflow's webhook trigger; the workflow runs `generate_image` and POSTs the result to the app's callback | The account the workflow runs in | Proof passed 2026-11-30, see below |
| CRM sync and campaigns | Planned: the email API key plus contact and event endpoints | The sub-account | Parked |

## Pattern: a Votel workflow as a service ("webhook in, step, webhook out")

Any workflow step can be offered to an app this way, not only images: `generate_image`, `generate_content` / `llm` (text), `sms`, `email`, `send_document`, `create_agent`.

1. **Template in the agency account.** Build the agent and its workflow there, test there (tests bill the agency), and make every later change there.
2. **Copies by snapshot.** Apply the snapshot to each client sub-account that needs it; later versions go out with Push Updates (Library, Snapshots). A change made in a copy is lost at the next update.
3. **The copy runs in the client's sub-account**, so the client's account pays for what it uses.
4. **Trigger:** a webhook trigger. Its URL (`/api/webhooks/<account>/<agent>/<trigger>`) is created when the agent goes live and shows only in the workflow builder: the MCP tools do not return it. Copy it once per copy and keep it per business on the app's server, never in the browser.
5. **Payload:** the POST body is read as `{{trigger.payload.<key>}}`. In the Agent Simulator (`test_agent_workflow`) the keys must be passed nested as `{"trigger": {"payload": {...}}}`, or they resolve empty.
6. **Answer:** an outbound `webhook` step POSTs the step's outputs (for an image, `{{stage_outputs.<step>.image_url}}` and `.file_path`) to the app's callback. The app accepts a callback only for a request id it issued itself: unguessable, still waiting, used once. So no shared secret has to be copied into every sub-account.
7. **Asynchronous:** the webhook answers at once with a queued job; the result arrives later at the callback. The app shows a waiting state until then.

## Rule: how a Stellara app's Votel pieces are named and packaged (owner, 2026-11-30)

This holds for this app and for every future Stellara app that integrates with Votel.

1. **One product, one package.** Everything in Votel an app needs (agents and their workflows, forms, fields) goes into **one snapshot named for the product**, `<Product line> · <App>` (here `Distribution · Order Portal`), versioned. A new client sub-account gets it with one apply; changes go out with Push Updates. Never a snapshot per feature.
2. **One services agent per app** for everything that runs in the background (webhook in, a step, webhook out), named `<Product line> · Services · <App>` (here `Distribution · Services · Order Portal`), with **one workflow per service** ("Product photo", later others). A workflow can be switched off on its own.
3. **A separate agent only for what talks to people** (a phone or chat agent that takes orders), named `<Product line> · <Role> · <App>`, in the same package.
4. **Names follow the agency's pattern** `<Line> · <Kind> · <Name>` (as "Legal · Front desk · EN"), and the product's agents sit in an agent folder named for the line (`Distribution`), created on the Agents page. The folder is kept in every client sub-account too, so the product's agents stay apart from any the business builds itself (owner, 2026-12-03). Applying a snapshot does not reliably keep it: on LAMO the Services agent arrived outside the folder while the Support inbox agent arrived inside (2026-12-03; cause UNVERIFIED), so after each apply move the product's agents into the folder (`update_ai_agent` with `folder_name`).
5. **Built and changed only in the agency account**; sub-account copies are never edited (an edited copy is not updated by Push Updates).
6. Votel's tools rename agents but not snapshots: a snapshot's name is changed in Library, Snapshots. Re-applying the same snapshot updates the copy in place (same agent id, no duplicate; verified 2026-11-30); applying a different snapshot holding the same agent may copy it again.

## Facts found (2026-11-30)

- Votel's public HTTP API has no image generation; it exists only as a workflow step and as an assistant (MCP) tool. Source: `get_api_reference`.
- `generate_image` providers: `openai` (default model `gpt-image-2`), `gemini`, `ideogram`. The step's docs say each image is billed at about $0.25, with no price per model. UNVERIFIED: whether the charge differs by model.
- **Proof run, 2026-11-30, agency account:** one POST to the webhook URL answered at once with `"Webhook received and queued for processing"` and a job id. The run (`openai`, 1:1) took about 2 minutes, made a 1024×1024 PNG of 1.8 MB saved under the media folder "AI generations", ran the outbound webhook and completed. Balance Activity billed **$0.24** as "AI Media Credits". Source: `query_activity_logs` (agent_runs, balance_activity), `list_generated_images`.
- The run's progress and steps show in the `agent_runs` activity log (running, then completed with each step); the images show in `list_generated_images`.
- In a real run the POST body reaches `{{trigger.payload.<key>}}`: the portal sends the keys both at the top level and under `payload`, and the prompt received the product's name (2026-11-30, ARROZ CON LECHE drew a rice pudding). Which of the two it read is still unknown; sending both is harmless.
- **First live run, 2026-11-30:** the callback reached the portal and the picture downloaded, but keeping it failed: the generator's 1.8 MB PNG was over the 1 MB per-file limit of the bucket it was put in. Full-size originals now wait in a bucket of their own (`photo-originals`, 20 MB) while Supabase Storage resizes them. The second run: asked 3:37:54 PM, applied 3:39:51 PM (about 2 minutes), notification delivered. Lesson: size limits on a bucket apply to everything passing through it, not only to what is kept.
- The generated file is far larger than a thumbnail needs: the app downloads it once and makes its own sizes.
- Going live with an agent needs the owner's word each time; the workflow fires only while the agent is live.
- The agent needs no channel of its own to run a webhook workflow; a chat channel with no widget and no greeting reaches no one.
