# Test case generation with an ICA agent

ICA (IBM Consulting Advantage) is not available from this workspace, so this step has to be run from your ICA access.
Suggested agent: **API Testcase generator** (back end) and **Test case generator for React** (UI).

1. Open ICA and choose the agent above.
2. Provide as input:
   * API agent: [`docs/openapi.yaml`](openapi.yaml) plus the business rules in [`docs/data-model.md`](data-model.md).
   * React agent: the page files in `frontend/src/pages/` and the journeys listed in the README.
3. Prompt: *"Generate functional, negative and boundary test cases for the online bookstore. Include the 48 hour
   cancellation window, gift point redemption limits, stock exhaustion during checkout, quantity limit of 10 per book,
   authentication/authorization (accessing another user's order), and input validation."*
4. Save the generated cases to `docs/ica-generated-tests/` and compare them against the existing automated tests in
   `backend/tests/` and `frontend/src/test/`; automate any gaps.
5. Mention the ICA agent used and the outcome in the pull request description.
