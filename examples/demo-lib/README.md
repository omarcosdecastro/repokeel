# @repokeel/demo-lib

> Format a repository name and its governance stage as a label. This example runs from the RepoKeel checkout.

## Quick Start

From this example directory, run the two tests. They need Node.js and no external packages.

```bash
npm test
```

## What It Does

```js
import { formatRepositoryLabel } from './src/index.js';

formatRepositoryLabel('garden', 'public'); // '[PUBLIC] garden'
formatRepositoryLabel('garden');           // '[SEED] garden'
```

## Architecture

The exported function lives in [src/index.js](src/index.js). [The tests](test/index.test.js) cover an explicit stage and the default stage.

<img src="assets/architecture.svg" alt="Source in src/, tests in test/, CI workflow in .github/workflows/." width="100%" />

## Status & Limitations

An empty name raises an error. The stage is a display label supplied by the caller.

## Contributing

See [the contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md).

## License

[MIT](LICENSE).
