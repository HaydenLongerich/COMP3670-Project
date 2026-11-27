
let playerBoard = [];
let enemyBoard = [];

let shipSizes = [5, 4, 3, 3, 2];
let shipNames = [
    "Carrier",
    "Battleship",
    "Cruiser",
    "Submarine",
    "Destroyer"
];

let shipIndex = 0;
let horizontal = true;
let started = false;
let gameOver = false;
let playerTurn = true;
let enemyTimer;

let statusText = document.getElementById("status");

// Create an empty board
function emptyBoard() {
    let board = [];

    for (let row = 0; row < 10; row++) {
        board[row] = [];

        for (let col = 0; col < 10; col++) {
            board[row][col] = 0;
        }
    }

    return board;
}

// Draw one board
function drawBoard(board, id, isPlayer) {
    let boardDiv = document.getElementById(id);
    boardDiv.innerHTML = "";

    for (let row = 0; row < 10; row++) {
        for (let col = 0; col < 10; col++) {
            let cell = document.createElement("div");
            cell.className = "cell";

            let value = board[row][col];

            if (value == 9) {
                cell.classList.add("miss");
                cell.textContent = "•";
            } else if (value < 0) {
                cell.classList.add("hit");
                cell.textContent = "×";
            } else if (value > 0 && isPlayer) {
                cell.classList.add("ship");
            }

            cell.onclick = function() {
                if (isPlayer && !started && !gameOver) {
                    placePlayerShip(row, col);
                } else if (!isPlayer && started) {
                    attackEnemy(row, col);
                }
            };

            boardDiv.appendChild(cell);
        }
    }
}

// Update both boards
function updateBoards() {
    drawBoard(playerBoard, "playerBoard", true);
    drawBoard(enemyBoard, "enemyBoard", false);

    document.getElementById("playerShips").textContent =
        started ? countShips(playerBoard) : 5;

    document.getElementById("enemyShips").textContent =
        countShips(enemyBoard);
}

// Check if a ship fits
function canPlace(board, row, col, size, direction) {
    for (let i = 0; i < size; i++) {
        let r = direction ? row : row + i;
        let c = direction ? col + i : col;

        if (r >= 10 || c >= 10) {
            return false;
        }

        if (board[r][c] != 0) {
            return false;
        }
    }

    return true;
}

// Put a ship on the board
function placeShip(board, row, col, size, direction, id) {
    for (let i = 0; i < size; i++) {
        let r = direction ? row : row + i;
        let c = direction ? col + i : col;

        board[r][c] = id;
    }
}

// Manually place ships
function placePlayerShip(row, col) {
    if (shipIndex >= shipSizes.length) {
        return;
    }

    let size = shipSizes[shipIndex];

    if (!canPlace(playerBoard, row, col, size, horizontal)) {
        statusText.textContent = "Ship does not fit here!";
        return;
    }

    placeShip(
        playerBoard,
        row,
        col,
        size,
        horizontal,
        shipIndex + 1
    );

    shipIndex++;

    if (shipIndex == shipSizes.length) {
        statusText.textContent = "Fleet ready! Start Battle.";
    } else {
        statusText.textContent =
            "Place " + shipNames[shipIndex] +
            " - Length: " + shipSizes[shipIndex];
    }

    updateBoards();
}

// Randomly place ships
function randomShips(board) {
    for (let i = 0; i < shipSizes.length; i++) {
        let placed = false;

        while (!placed) {
            let row = Math.floor(Math.random() * 10);
            let col = Math.floor(Math.random() * 10);
            let direction = Math.random() > 0.5;

            if (canPlace(
                board,
                row,
                col,
                shipSizes[i],
                direction
            )) {
                placeShip(
                    board,
                    row,
                    col,
                    shipSizes[i],
                    direction,
                    i + 1
                );

                placed = true;
            }
        }
    }
}

// Count unhit squares on one ship
function remainingParts(board, shipID) {
    let remaining = 0;

    for (let row = 0; row < 10; row++) {
        for (let col = 0; col < 10; col++) {
            if (board[row][col] == shipID) {
                remaining++;
            }
        }
    }

    return remaining;
}

// Count ships that have not sunk
function countShips(board) {
    let count = 0;

    for (let id = 1; id <= 5; id++) {
        if (remainingParts(board, id) > 0) {
            count++;
        }
    }

    return count;
}

// Attack exactly one square
function fireShot(board, row, col) {
    let value = board[row][col];

    // Already attacked
    if (value < 0 || value == 9) {
        return null;
    }

    // Miss
    if (value == 0) {
        board[row][col] = 9;
        return "MISS!";
    }

    // Hit one ship square
    board[row][col] = -value;

    let remaining = remainingParts(board, value);

    if (remaining == 0) {
        return "SHIP SUNK! " + shipNames[value - 1];
    }

    return "HIT! " + remaining +
        " square(s) remaining on this ship.";
}

// Player attacks the enemy
function attackEnemy(row, col) {
    if (!started || !playerTurn || gameOver) {
        return;
    }

    let result = fireShot(enemyBoard, row, col);

    if (result == null) {
        statusText.textContent = "You already attacked that square!";
        return;
    }

    playerTurn = false;

    updateBoards();

    statusText.textContent = result;
    statusText.style.color =
        result == "MISS!" ? "#79baff" : "#ff6262";

    if (countShips(enemyBoard) == 0) {
        statusText.textContent =
            "VICTORY! You destroyed the enemy fleet!";

        statusText.style.color = "#61ce88";
        gameOver = true;
        return;
    }

    enemyTimer = setTimeout(enemyAttack, 1200);
}

// Computer attacks the player
function enemyAttack() {
    if (gameOver || !started) {
        return;
    }

    let row;
    let col;

    do {
        row = Math.floor(Math.random() * 10);
        col = Math.floor(Math.random() * 10);
    } while (
        playerBoard[row][col] < 0 ||
        playerBoard[row][col] == 9
    );

    let result = fireShot(playerBoard, row, col);

    updateBoards();

    statusText.textContent = "Enemy: " + result;
    statusText.style.color =
        result == "MISS!" ? "#79baff" : "#ff6262";

    if (countShips(playerBoard) == 0) {
        statusText.textContent =
            "DEFEAT! Your fleet was destroyed.";

        statusText.style.color = "#ff6262";
        gameOver = true;
        return;
    }

    enemyTimer = setTimeout(function() {
        if (gameOver || !started) {
            return;
        }

        playerTurn = true;
        statusText.textContent = "Your Turn - Select a target";
        statusText.style.color = "#79baff";
    }, 1000);
}

// Rotate ships
document.getElementById("rotate").onclick = function() {
    if (started || gameOver) {
        return;
    }

    horizontal = !horizontal;

    statusText.textContent = horizontal
        ? "Horizontal Placement"
        : "Vertical Placement";
};

// Random placement button
document.getElementById("random").onclick = function() {
    if (started || gameOver) {
        return;
    }

    playerBoard = emptyBoard();
    randomShips(playerBoard);

    shipIndex = 5;

    statusText.textContent = "Fleet ready! Start Battle.";
    statusText.style.color = "#79baff";

    updateBoards();
};

// Start battle
document.getElementById("start").onclick = function() {
    if (started || gameOver) {
        return;
    }

    if (shipIndex != 5) {
        statusText.textContent = "Place all five ships first!";
        return;
    }

    started = true;
    playerTurn = true;

    statusText.textContent = "Your Turn - Select a target";
    statusText.style.color = "#79baff";

    document.getElementById("rotate").disabled = true;
    document.getElementById("random").disabled = true;
    document.getElementById("start").disabled = true;
};

// Reset the entire game
function resetGame() {
    clearTimeout(enemyTimer);

    playerBoard = emptyBoard();
    enemyBoard = emptyBoard();

    shipIndex = 0;
    horizontal = true;
    started = false;
    gameOver = false;
    playerTurn = true;

    randomShips(enemyBoard);

    statusText.textContent = "Place Carrier - Length: 5";
    statusText.style.color = "#79baff";

    document.getElementById("rotate").disabled = false;
    document.getElementById("random").disabled = false;
    document.getElementById("start").disabled = false;

    updateBoards();
}

document.getElementById("reset").onclick = resetGame;

// Leave game
document.getElementById("leave").onclick = function() {
    if (confirm("Do you want to leave the game?")) {
        clearTimeout(enemyTimer);
        window.location.href = "../MainMenu/index.html";
    }
};

resetGame();
