# Vendored workflow client

The published `@chaitin-ai/agent-compose-client` version used by this UI does
not yet contain the v2 Workflow services. The two generated files under
`agentcompose/v2/` are therefore temporarily vendored from the sibling backend
repository:

```bash
cp ../proto-client/src/agentcompose/v2/agentcompose_pb.ts \
  src/generated/agentcompose/v2/agentcompose_pb.ts
cp ../proto-client/src/agentcompose/v2/agentcompose_connect.ts \
  src/generated/agentcompose/v2/agentcompose_connect.ts
```

Do not replace the npm dependency with a `file:` dependency. Local filesystem
dependencies make CI and production image builds non-reproducible. Remove this
vendored copy and switch the workflow imports back to the package after a
published client release includes the same Workflow contract.
