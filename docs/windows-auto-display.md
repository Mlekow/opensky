# Windows: choose a screen for a typed task

This fork selects one screen for non-live, typed AI requests on Windows. Try **Describe the second monitor** or **描述第二块屏幕**. Screen 1 is the primary display. Other displays are numbered from left to right, then top to bottom; this order is independent of the numbers in Windows Settings. “Secondary” only identifies a unique display on a two-screen setup.

If the request does not name a screen, Opensky looks for a matching visible window title or application label locally, then uses the foreground window if none match. It does not ask a model to inspect previews of every monitor. Window labels are matched against the original request, not sent separately as a list. If a matching app spans multiple equally likely screens, focus the intended window or specify a screen number.

The selected **whole screen** goes to the currently selected model provider as usual. Capture, pointer, markup and action review use the same screen for the turn. A missing or ambiguous source, or a changed display or pinned target window, stops the turn without sharing another screen. On a pinned turn, verification is visual-only rather than sending Windows UI Automation labels that might be from another window. A keyboard action is refused if focus is outside the chosen display.

Single-screen requests without an explicit screen, continuous voice/screen sharing and built-in shortcuts retain their existing paths. No new provider or background capture is introduced.
