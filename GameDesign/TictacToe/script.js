
let board = ["", "", "", "", "", "", "", "", ""];
let currentPlayer = "X";

let xWins = 0;
let oWins = 0;

let gameOver = false;
let winningCells = [];

let statusText = document.getElementById("status");

// Draw the game board
function drawBoard(lastMove = -1) {
    let boardDiv = document.getElementById("board");
    boardDiv.innerHTML = "";

    for (let i = 0; i < 9; i++) {
        let cell = document.createElement("button");
        cell.className = "cell";
        cell.textContent = board[i];

        if (board[i] == "X") {
            cell.classList.add("x");
        }

        if (board[i] == "O") {
            cell.classList.add("o");
        }

        if (i == lastMove) {
            cell.classList.add("pop");
        }

        if (winningCells.includes(i)) {
            cell.classList.add("winning");
        }

        cell.disabled = board[i] != "" || gameOver;

        cell.onclick = function() {
            makeMove(i);
        };

        boardDiv.appendChild(cell);
    }
}

// Make a move
function makeMove(index) {
    if (board[index] != "" || gameOver) {
        return;
    }

    board[index] = currentPlayer;

    let winner = checkWinner();

    if (winner.length > 0) {
        winningCells = winner;
        gameOver = true;

        if (currentPlayer == "X") {
            xWins++;
            statusText.textContent = "Player X Wins!";
        } else {
            oWins++;
            statusText.textContent = "Player O Wins!";
        }

        document.getElementById("xWins").textContent = xWins;
        document.getElementById("oWins").textContent = oWins;

        drawBoard(index);
        return;
    }

    if (board.every(function(cell) {
        return cell != "";
    })) {
        gameOver = true;
        statusText.textContent = "It's a Draw!";
        drawBoard(index);
        return;
    }

    currentPlayer = currentPlayer == "X" ? "O" : "X";

    statusText.textContent = "Player " + currentPlayer + "'s Turn";

    drawBoard(index);
}

// Check for three in a row
function checkWinner() {
    let combinations = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8],
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8],
        [0, 4, 8],
        [2, 4, 6]
    ];

    for (let combo of combinations) {
        let a = combo[0];
        let b = combo[1];
        let c = combo[2];

        if (
            board[a] != "" &&
            board[a] == board[b] &&
            board[b] == board[c]
        ) {
            return combo;
        }
    }

    return [];
}

// Reset the board
function resetGame() {
    board = ["", "", "", "", "", "", "", "", ""];

    currentPlayer = "X";
    gameOver = false;
    winningCells = [];

    statusText.textContent = "Player X's Turn";

    drawBoard();
}

// Reset button
document.getElementById("reset").onclick = resetGame;

// Leave button
document.getElementById("leave").onclick = function() {
    if (confirm("Do you want to leave the game?")) {
        window.location.href = "../MainMenu/index.html";
    }
};

// Start the game
resetGame();
