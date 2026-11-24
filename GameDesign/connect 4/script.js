
let board = [];
let currentPlayer = 1;
let selectedColumn = -1;

let redWins = 0;
let yellowWins = 0;

let gameOver = false;
let busy = false;

let statusText = document.getElementById("status");

// Create empty board
function createBoard() {
    board = [];

    for (let row = 0; row < 6; row++) {
        board[row] = [];

        for (let col = 0; col < 7; col++) {
            board[row][col] = 0;
        }
    }
}

// Draw board
function drawBoard(lastRow = -1, lastCol = -1, winning = []) {
    let boardDiv = document.getElementById("board");
    boardDiv.innerHTML = "";

    for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 7; col++) {
            let cell = document.createElement("div");
            cell.className = "cell";

            if (board[row][col] == 1) {
                cell.classList.add("red-piece");
            }

            if (board[row][col] == 2) {
                cell.classList.add("yellow-piece");
            }

            if (col == selectedColumn && !gameOver) {
                cell.classList.add("selected");

                if (board[row][col] == 0 &&
                    row == findOpenRow(col)) {

                    if (currentPlayer == 1) {
                        cell.classList.add("preview-red");
                    } else {
                        cell.classList.add("preview-yellow");
                    }
                }
            }

            if (row == lastRow && col == lastCol) {
                cell.classList.add("drop");
            }

            for (let spot of winning) {
                if (spot.row == row && spot.col == col) {
                    cell.classList.add("winning");
                }
            }

            cell.onclick = function() {
                selectColumn(col);
            };

            boardDiv.appendChild(cell);
        }
    }
}

// Find lowest empty space
function findOpenRow(col) {
    for (let row = 5; row >= 0; row--) {
        if (board[row][col] == 0) {
            return row;
        }
    }

    return -1;
}

// Select or drop a piece
function selectColumn(col) {
    if (gameOver || busy) {
        return;
    }

    if (findOpenRow(col) == -1) {
        statusText.textContent = "This column is full!";
        return;
    }

    // First click selects column
    if (selectedColumn != col) {
        selectedColumn = col;

        statusText.textContent =
            "Column " + (col + 1) + " selected. Click again to drop.";

        drawBoard();
        return;
    }

    // Second click drops piece
    dropPiece(col);
}

// Drop piece
function dropPiece(col) {
    let row = findOpenRow(col);

    if (row == -1) {
        return;
    }

    board[row][col] = currentPlayer;

    selectedColumn = -1;
    busy = true;

    let winning = checkWinner(row, col);

    drawBoard(row, col, winning);

    setTimeout(function() {
        busy = false;

        if (winning.length > 0) {
            gameOver = true;

            if (currentPlayer == 1) {
                redWins++;
                statusText.textContent = "Red Player Wins!";
            } else {
                yellowWins++;
                statusText.textContent = "Yellow Player Wins!";
            }

            document.getElementById("redWins").textContent = redWins;
            document.getElementById("yellowWins").textContent = yellowWins;

            return;
        }

        if (boardFull()) {
            gameOver = true;
            statusText.textContent = "It's a Draw!";
            return;
        }

        currentPlayer = currentPlayer == 1 ? 2 : 1;

        if (currentPlayer == 1) {
            statusText.textContent = "Red Player's Turn";
        } else {
            statusText.textContent = "Yellow Player's Turn";
        }

        drawBoard();
    }, 400);
}

// Check four connected pieces
function checkWinner(row, col) {
    let directions = [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1]
    ];

    for (let direction of directions) {
        let dr = direction[0];
        let dc = direction[1];

        let connected = [{row: row, col: col}];

        for (let side of [-1, 1]) {
            let r = row + dr * side;
            let c = col + dc * side;

            while (
                r >= 0 && r < 6 &&
                c >= 0 && c < 7 &&
                board[r][c] == currentPlayer
            ) {
                connected.push({row: r, col: c});

                r += dr * side;
                c += dc * side;
            }
        }

        if (connected.length >= 4) {
            return connected;
        }
    }

    return [];
}

// Check if all columns are full
function boardFull() {
    for (let col = 0; col < 7; col++) {
        if (findOpenRow(col) != -1) {
            return false;
        }
    }

    return true;
}

// Reset board but keep win scores
function resetGame() {
    createBoard();

    currentPlayer = 1;
    selectedColumn = -1;
    gameOver = false;
    busy = false;

    statusText.textContent = "Red Player's Turn";

    drawBoard();
}

document.getElementById("reset").onclick = resetGame;

document.getElementById("leave").onclick = function() {
    if (confirm("Do you want to leave the game?")) {
        window.location.href = "../MainMenu/index.html";
    }
};

resetGame();
