Quota Guard adds a quiet warning pill above the composer when an agent's context size, turn count, or Claude and Antigravity quota windows cross configurable thresholds. It stays hidden while everything is healthy.

## How it works

The plugin reads the selected agent's usage and timeline from Paseo, plus Claude and Antigravity quota windows from Paseo's provider usage reports. The pill opens a popover with exact context size, peak observed context, turn count, active reasons, quota windows, an Insert /compact button that places /compact in the composer, and a Dismiss button. One click inserts the command; it does not send the message. Dismiss hides active warnings, keeps dismissed quota windows hidden across tabs until their reset time changes, and suppresses context or turn warnings for that agent until a higher context tier or a new session.

## Settings

Settings > Plugins > Quota Guard has four host-scoped thresholds: context warning tokens (default 150000), context critical tokens (default 250000), turns warning (default 25), and quota warning percent (default 85). A context or quota window at 100 percent is treated as critical.

## Limits and data

The plugin reads agent usage and timeline data from its Paseo host and quota windows from the host's existing provider usage reports. It does not read credential files or call vendor APIs directly. Antigravity reports quota only after Paseo Usage refreshes it manually, so those windows stay empty or stale until refreshed there. Peak context is the highest value observed while the plugin has been running.
