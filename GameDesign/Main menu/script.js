
let games = {
    TicTacToe: {
        name: "Tic Tac Toe",
        description: "Get three in a row before your opponent.",
        points: 1
    },
    Connect4: {
        name: "Connect 4",
        description: "Connect four pieces in a row to win.",
        points: 3
    },
    Hangmen: {
        name: "Hangman",
        description: "Guess the hidden word before you run out of attempts.",
        points: 2
    },
    Battleship: {
        name: "Battleship",
        description: "Find and destroy all enemy ships.",
        points: 3
    },
    TriviaRoyale: {
        name: "Trivia Royale",
        description: "Answer trivia questions and beat your opponent.",
        points: 5
    }
};

let selectedGame = null;

let player = {
    name: "Player 1",
    score: 0,
    wins: 0,
    played: 0,
    friends: [],
    partners: [],
    history: []
};

let series = {
    playerOne: 0,
    playerTwo: 0,
    ended: false
};

// Load saved profile
let savedPlayer = localStorage.getItem("gameLoungePlayer");

if (savedPlayer) {
    try {
        player = { ...player, ...JSON.parse(savedPlayer) };
    } catch (error) {
        console.log("Could not load player profile.");
    }
}

// Load saved series
let savedSeries = localStorage.getItem("gameLoungeSeries");

if (savedSeries) {
    try {
        series = { ...series, ...JSON.parse(savedSeries) };
    } catch (error) {
        console.log("Could not load series.");
    }
}

function savePlayer() {
    localStorage.setItem("gameLoungePlayer", JSON.stringify(player));
}

function saveSeries() {
    localStorage.setItem("gameLoungeSeries", JSON.stringify(series));
}

// Switch between Home and Profile
function showPage(pageName) {
    document.querySelectorAll(".page").forEach(function(page) {
        page.classList.remove("active-page");
    });

    let page = document.getElementById(pageName);

    if (!page) {
        return;
    }

    page.classList.add("active-page");

    document.querySelectorAll("nav button").forEach(function(button) {
        button.classList.remove("active");
    });

    let navButton = document.getElementById(pageName + "Nav");

    if (navButton) {
        navButton.classList.add("active");
    }

    window.location.hash = pageName;

    updateProfile();
    window.scrollTo(0, 0);
}

// Select a game from sidebar
function selectGame(gameName) {
    if (!games[gameName]) {
        return;
    }

    if (series.ended) {
        document.getElementById("seriesStatus").textContent =
            "The series has ended. Start a new series to play again.";
        return;
    }

    selectedGame = gameName;
    let game = games[gameName];

    showPage("home");

    document.getElementById("selectedGameName").textContent =
        game.name;

    document.getElementById("gameDescription").textContent =
        game.description;

    document.getElementById("gamePoints").textContent =
        "Winner earns +" + game.points + " series points";

    document.getElementById("startGameButton").disabled = false;

    document.querySelectorAll(".sidebar > button").forEach(function(button) {
        button.classList.remove("selected");

        if (button.textContent.trim() == game.name) {
            button.classList.add("selected");
        }
    });

    document.getElementById("seriesStatus").textContent =
        game.name + " selected. Click Start Game to play.";
}

// Open selected game
function startSelectedGame() {
    if (!selectedGame || series.ended) {
        return;
    }

    window.location.href = "../" + selectedGame + "/index.html";
}

// Select another game
function nextGame() {
    if (series.ended) {
        alert("The series has ended.");
        return;
    }

    selectedGame = null;

    document.getElementById("selectedGameName").textContent =
        "Choose a Game";

    document.getElementById("gameDescription").textContent =
        "Select another game from the left menu.";

    document.getElementById("gamePoints").textContent = "";

    document.getElementById("startGameButton").disabled = true;

    document.querySelectorAll(".sidebar > button").forEach(function(button) {
        button.classList.remove("selected");
    });

    document.getElementById("seriesStatus").textContent =
        "Choose any game. You do not have to play all five.";

    showPage("home");
}

// End the current series
function requestEndSeries() {
    if (series.ended) {
        if (confirm("Start a new series?")) {
            series = {
                playerOne: 0,
                playerTwo: 0,
                ended: false
            };

            saveSeries();
            updateScores();
            nextGame();
        }

        return;
    }

    // Temporary local confirmation
    let playerOneAgrees = confirm(
        "Player 1: Do you agree to end the series?"
    );

    if (!playerOneAgrees) {
        return;
    }

    let playerTwoAgrees = confirm(
        "Player 2: Do you agree to end the series?"
    );

    if (!playerTwoAgrees) {
        alert("Both players must agree to end the series.");
        return;
    }

    series.ended = true;
    saveSeries();

    let result = "";

    if (series.playerOne > series.playerTwo) {
        result = "Player 1 Wins the Series!";
    } else if (series.playerTwo > series.playerOne) {
        result = "Player 2 Wins the Series!";
    } else {
        result = "The Series is a Tie!";
    }

    showPage("home");

    selectedGame = null;

    document.getElementById("selectedGameName").textContent =
        result;

    document.getElementById("gameDescription").textContent =
        "Final Score: " + series.playerOne +
        " - " + series.playerTwo;

    document.getElementById("gamePoints").textContent =
        "Series Completed";

    document.getElementById("startGameButton").disabled = true;

    document.getElementById("seriesStatus").textContent =
        "Click End Series again to start a new series.";

    updateScores();
}

// Update score display
function updateScores() {
    document.getElementById("playerOneName").textContent =
        player.name;

    document.getElementById("playerOneScore").textContent =
        series.playerOne;

    document.getElementById("playerTwoScore").textContent =
        series.playerTwo;
}

// Change profile username
function changeUsername() {
    let input = document.getElementById("usernameInput");
    let newName = input.value.trim();

    if (newName == "") {
        alert("Please enter a username.");
        return;
    }

    player.name = newName;
    input.value = "";

    savePlayer();
    updateProfile();
    updateScores();
}

// Add friend
function addFriend() {
    let input = document.getElementById("friendInput");
    let friendName = input.value.trim();

    if (friendName == "") {
        alert("Please enter a username.");
        return;
    }

    if (player.friends.includes(friendName)) {
        alert("This friend is already on your list.");
        return;
    }

    player.friends.push(friendName);
    input.value = "";

    savePlayer();
    updateFriends();
}

// Remove friend
function removeFriend(index) {
    player.friends.splice(index, 1);

    savePlayer();
    updateFriends();
}

// Update friends list
function updateFriends() {
    let list = document.getElementById("friendsList");
    list.innerHTML = "";

    if (player.friends.length == 0) {
        list.textContent = "No friends added yet.";
        return;
    }

    player.friends.forEach(function(friend, index) {
        let item = document.createElement("div");
        item.className = "friend-item";

        let name = document.createElement("span");
        name.textContent = friend;

        let removeButton = document.createElement("button");
        removeButton.textContent = "Remove";

        removeButton.onclick = function() {
            removeFriend(index);
        };

        item.appendChild(name);
        item.appendChild(removeButton);

        list.appendChild(item);
    });
}

// Update profile information
function updateProfile() {
    document.getElementById("profileName").textContent =
        player.name;

    document.getElementById("totalScore").textContent =
        player.score;

    document.getElementById("totalWins").textContent =
        player.wins;

    document.getElementById("gamesPlayed").textContent =
        player.played;

    let partners = document.getElementById("bestPartners");

    partners.textContent = player.partners.length
        ? player.partners.join(", ")
        : "No partners yet.";

    let history = document.getElementById("gameHistory");

    history.textContent = player.history.length
        ? player.history.join(" | ")
        : "No games played yet.";

    updateFriends();
}

// Load page
function loadPage() {
    let pageName = window.location.hash.substring(1);

    if (pageName != "profile") {
        pageName = "home";
    }

    showPage(pageName);
}

window.addEventListener("hashchange", loadPage);

updateScores();
loadPage();
