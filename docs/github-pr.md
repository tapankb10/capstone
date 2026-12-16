# Publishing to your personal GitHub (PR with manager access)

```bash
git init -b main
git add . && git status          # confirm no .env or node_modules is staged
git commit -m "Initial commit"
git checkout -b feature/online-bookstore   # (do the initial commit on main first, then branch for the PR)
# create an empty repo on github.com (e.g. "capstone-bookstore"), then:
git remote add origin https://github.com/<your-user>/capstone-bookstore.git
git push -u origin main
git push -u origin feature/online-bookstore
```

Open a pull request `feature/online-bookstore` -> `main`, then add your manager under
**Settings -> Collaborators** (or via your organisation's process) so they can review it.
