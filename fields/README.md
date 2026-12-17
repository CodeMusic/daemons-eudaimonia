# FIELDS

Talk with the daemons who work DAEMONS' channels, one or several at a time, and write them letters (D-MAIL). Every in-app word
is DRAFT. EUDAIMONIA shows it at `/fields/`, and the COMMS app (daemons-comms) reaches it through there.

From the repository's root, `./bindEudaimonia.sh fields` serves it on port 4743, and `fields always` keeps it running (with
`--email`, real email too). It answers this machine, a private network and the tailnet. You sign in on EUDAIMONIA, on the
same host. Daemons answer through the companion hub, with `FIELDS_HUB_URL` and `FIELDS_HUB_KEY` in `~/.fields.env`. Its
conversations are in `fields/data/`, never committed. `npm test` runs its tests with the site's; `node fields/test/demo.ts`
is a made-up copy to look at. `LAYOUT.md` says where the code is. Until 2026-12-16 it was a repository of its own,
daemons-fields; its history came with it.
