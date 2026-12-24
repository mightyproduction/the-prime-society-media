# Public TV programme composition

The public Mega Prime TV player composes the live picture in the viewer's browser from video tracks published to the station's LiveKit production room.

When the Director, Manager or assigned broadcaster starts public TV output, the station-output-control function saves the selected layout and graphics metadata to the active station transmission. The public station-live-token function returns that metadata with a short-lived subscribe-only token.

Supported layouts:
- **Studio grid**: available studio and reporter camera tracks appear in a grid.
- **Reporter side-by-side**: a reporter camera is placed in the main panel and other cameras appear in a side column.
- **Reporter full screen**: the reporter camera fills the programme picture; if no reporter is connected, the first studio camera is used.

The player renders the station bug, programme title, presenter name, **LIVE FROM** lower-third and news ticker as text overlays. Text is inserted with textContent, not interpreted as HTML.

No LiveKit Egress or RTMP endpoint is required for the website's direct WebRTC TV player. The viewer composes the picture locally, so different viewers each use their own browser/device resources. The LiveKit free plan's published usage limits still apply.

The old Egress HTML template is not part of the current public player flow.
