
import os
import numpy as np
import pandas as pd

# Make results reproducible
np.random.seed(42)

# Generate 1,000 synthetic renter-room combinations
number_of_samples = 1000

data = []

for _ in range(number_of_samples):

    # Generate renter preference priorities
    priorities = np.random.dirichlet([2, 2, 2, 2])

    rent_priority = priorities[0]
    deposit_priority = priorities[1]
    lease_priority = priorities[2]
    inclusion_priority = priorities[3]

    # Generate preference-fit scores
    rent_fit = np.random.uniform(0, 1)
    deposit_fit = np.random.uniform(0, 1)
    lease_fit = np.random.uniform(0, 1)
    inclusion_fit = np.random.choice([
        0.0,
        1 / 3,
        2 / 3,
        1.0
    ])

    # Calculate target suitability score
    suitability_score = (
        rent_fit * rent_priority
        + deposit_fit * deposit_priority
        + lease_fit * lease_priority
        + inclusion_fit * inclusion_priority
    ) * 100

    data.append({
        "rent_fit": rent_fit,
        "deposit_fit": deposit_fit,
        "lease_fit": lease_fit,
        "inclusion_fit": inclusion_fit,
        "rent_priority": rent_priority,
        "deposit_priority": deposit_priority,
        "lease_priority": lease_priority,
        "inclusion_priority": inclusion_priority,
        "suitability_score": suitability_score
    })

# Create DataFrame
df = pd.DataFrame(data)

# Save dataset inside backend/data
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data_folder = os.path.join(project_root, "data")

os.makedirs(data_folder, exist_ok=True)

output_path = os.path.join(
    data_folder,
    "matchmaking_training.csv"
)

df.to_csv(output_path, index=False)

print("Synthetic matchmaking dataset generated successfully!")
print(f"Total samples: {len(df)}")
print(f"Saved to: {output_path}")
print("\nDataset preview:")
print(df.head())
