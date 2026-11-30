
import os
import joblib
import pandas as pd

from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    mean_absolute_error,
    mean_squared_error,
    r2_score
)

# Locate project folders
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

data_path = os.path.join(
    project_root,
    "data",
    "matchmaking_training.csv"
)

model_folder = os.path.join(project_root, "models")
model_path = os.path.join(model_folder, "random_forest.joblib")

# Define input features and target
FEATURES = [
    "rent_fit",
    "deposit_fit",
    "lease_fit",
    "inclusion_fit",
    "rent_priority",
    "deposit_priority",
    "lease_priority",
    "inclusion_priority"
]

TARGET = "suitability_score"


def train_model():

    print("Loading matchmaking dataset...")

    if not os.path.exists(data_path):
        raise FileNotFoundError(
            f"Dataset not found: {data_path}"
        )

    df = pd.read_csv(data_path)

    # Validate required columns
    required_columns = FEATURES + [TARGET]
    missing_columns = [
        column for column in required_columns
        if column not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            f"Missing dataset columns: {missing_columns}"
        )

    if df[required_columns].isnull().any().any():
        raise ValueError(
            "Dataset contains missing values."
        )

    X = df[FEATURES]
    y = df[TARGET]

    print(f"Total samples: {len(df)}")

    # Split dataset: 80% training, 20% testing
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=42
    )

    print(f"Training samples: {len(X_train)}")
    print(f"Testing samples: {len(X_test)}")

    # Initialize Random Forest Regressor
    model = RandomForestRegressor(
        n_estimators=300,
        max_depth=None,
        min_samples_split=2,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1
    )

    print("\nTraining Random Forest Regressor...")

    model.fit(X_train, y_train)

    # Evaluate model on unseen test data
    predictions = model.predict(X_test)

    mae = mean_absolute_error(y_test, predictions)
    rmse = mean_squared_error(y_test, predictions) ** 0.5
    r2 = r2_score(y_test, predictions)

    print("\nMODEL EVALUATION RESULTS")
    print("------------------------")
    print(f"Mean Absolute Error (MAE): {mae:.4f}")
    print(f"Root Mean Squared Error (RMSE): {rmse:.4f}")
    print(f"R-squared (R2): {r2:.4f}")

    # Display feature importance
    print("\nFEATURE IMPORTANCE")
    print("------------------")

    importance = sorted(
        zip(FEATURES, model.feature_importances_),
        key=lambda item: item[1],
        reverse=True
    )

    for feature, score in importance:
        print(f"{feature}: {score:.4f}")

    # Save trained model
    os.makedirs(model_folder, exist_ok=True)

    joblib.dump(model, model_path)

    print("\nMODEL SAVED SUCCESSFULLY!")
    print(f"Location: {model_path}")


if __name__ == "__main__":
    train_model()
