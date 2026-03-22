 How to Commit Files to GitHub
To save your progress and sync with your GitHub repository, use these Git commands from the terminal:

Check which files have changed:

powershell
git status
Stage (add) your changes:

To add all changed files:
powershell
git add .
To add specific files:
powershell
git add App.tsx components/AddTrainModal.tsx
Commit your changes with a descriptive message:

powershell
git commit -m "Update train schema and refine conflict detection logic"